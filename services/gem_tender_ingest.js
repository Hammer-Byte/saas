import { logger } from "@hammerbyte/utils";
import { getAllGemTenderAiAnalysisRunsByTenderId } from "../db/gem_tender_ai_analysis_runs.js";
import { getGemAiAnalysisSetting } from "../db/gem_ai_analysis_settings.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import { AI_MODULES, resolveAiModule } from "../libs/ai_platforms.js";
import { checkGemTenderAiJobCriteria, isGemTenderAiAnalysisDone } from "../libs/gem_ai_analysis.js";
import { addGemTenderFromFiles, parseGemCardDateTime } from "../libs/tenderer/gem_tender_processor.js";
import { createGemTenderScanFinds } from "../db/gem_tender_scan_finds.js";
import { analyzeAndRecordGemTender } from "./gem_tender_ai_analysis.js";
import { getUserContextById } from "./authentication.js";
import { getGemAgentRun, recordGemAgentRunAi, recordGemAgentRunTender } from "./gem_agent.js";
import { GEM_SCANNER_FEATURES, requireGemScannerAuthority, scannerAuthError } from "./gem_scanner_access.js";

const GEM_BID_NUMBER = /^GEM\/\d{4}\/B\/\d+$/i;

async function readUploadedFile(file) {
    return Buffer.from(await file.arrayBuffer());
}

/** The AI scope check every tender goes through; same rules as the scan's instant check. */
export async function runIngestAiAnalysis({ tenderRowId, currentUser }) {
    const tender = await getGemTenderById({ id: tenderRowId });
    if (!tender) return { error: "Tender not found after adding" };
    if (isGemTenderAiAnalysisDone(await getAllGemTenderAiAnalysisRunsByTenderId({ tender_id: tender.id }))) {
        return { skipped: "already analysed" };
    }
    const criteria = checkGemTenderAiJobCriteria(tender, currentUser.id);
    if (!criteria.matches) return { skipped: `not analysed: ${criteria.reason}` };
    if (!(await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS))) {
        return { error: "No AI platform/model is configured for tender analysis" };
    }
    try {
        const settings = await getGemAiAnalysisSetting();
        const recorded = await analyzeAndRecordGemTender({
            tender,
            promptTemplate: settings.prompt_template,
            currentUser,
        });
        if (recorded.skipped) return { skipped: recorded.reason };
        return {
            status: recorded.analysis.status,
            description: recorded.analysis.description,
            action: recorded.analysis.action,
            applied: !!recorded.actionApplied,
            note: recorded.actionNote,
        };
    } catch (error) {
        logger.error(`API tender AI analysis ${tender.tender_id}: ${error}`);
        return { error: String(error?.message || error).slice(0, 300) };
    }
}

// AI checks of scanned tenders run in the background, two at a time, so a busy scan never floods the AI platform.
const AI_PARALLEL = 2;
let aiRunning = 0;
const aiWaiting = [];
function queueAiAnalysis(job) {
    aiWaiting.push(job);
    const next = () => {
        while (aiRunning < AI_PARALLEL && aiWaiting.length) {
            aiRunning++;
            aiWaiting
                .shift()()
                .catch((error) => logger.error(`GeM tender AI analysis (background): ${error}`))
                .finally(() => {
                    aiRunning--;
                    next();
                });
        }
    };
    next();
}

/** POST /api/gem-tenders/ingest: add a tender (bid + scope-of-work files) the way a scan would. */
export async function addGemTenderFromApi({ body, cookie, set }) {
    const currentUser = await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.START_SCAN],
    });
    if (!currentUser) return scannerAuthError(set);

    // Sent by the agent: the result is also recorded on that scan (its History row, AI result, finds).
    let scan = null;
    if (body.run_id) {
        scan = await getGemAgentRun({ id: body.run_id, currentUser });
        if (scan.status) {
            set.status = scan.status;
            return { error: "This scan is not running for you" };
        }
    }
    // The scan's "Run as" user owns what it adds (assignee, AI action); a plain call is owned by the caller.
    const owner = (scan && (await getUserContextById({ id: scan.run.created_by }))) || currentUser;
    const page = body.page || 0;
    const tenderId = body.tender_id.trim().toUpperCase();
    const failWith = async (status, error) => {
        set.status = status;
        if (scan) await recordGemAgentRunTender({ run_id: scan.run.id, page, tender_id: tenderId, kind: "failed", note: error });
        return { error };
    };

    if (!GEM_BID_NUMBER.test(tenderId)) return failWith(400, "tender_id must look like GEM/2026/B/1234567");

    const bidBuffer = await readUploadedFile(body.bid_document);
    if (!bidBuffer.length || bidBuffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
        return failWith(400, "bid_document must be a PDF file");
    }

    const cardDates = { start: null, end: null };
    for (const [key, field] of [
        ["start", "start_date_time"],
        ["end", "end_date_time"],
    ]) {
        if (!body[field]) continue;
        cardDates[key] = parseGemCardDateTime(body[field]);
        if (!cardDates[key]) return failWith(400, `${field} must look like 27-12-2026 03:30 PM`);
    }

    // Categories: the ones sent, else those the scan was scheduled for.
    const categoryIds = body.category_ids
        ? String(body.category_ids).split(",").map((id) => id.trim()).filter(Boolean)
        : String(scan?.agentRun.category_ids || "").split(",").filter(Boolean);
    const categories = [];
    for (const text of categoryIds) {
        const category = /^\d+$/.test(text) ? await getGemTenderCategoryById({ id: Number(text) }) : null;
        if (!category) return failWith(400, `Unknown category id "${text}"`);
        categories.push({ id: Number(category.id), name: category.name, kind: category.kind });
    }

    const specFiles = [];
    for (const file of [body.sow_documents].flat().filter(Boolean)) {
        specFiles.push({ name: String(file.name || "").split(/[\\/]/).pop(), buffer: await readUploadedFile(file) });
    }

    const added = await addGemTenderFromFiles({
        tenderId,
        bidBuffer,
        specFiles,
        cardDates,
        categories,
        document: body.document_url || null,
        scanUserId: owner.id,
    });
    if (added.outcome === "busy") {
        // Another request is adding this very tender: nothing is recorded, the sender tries again in a moment.
        set.status = 409;
        return { error: "This tender is being added right now" };
    }
    if (added.outcome === "failed") return failWith(422, added.error || "The tender could not be added");

    // Inside a scan the AI check runs after the answer is sent: it can take a minute, and the agent's request
    // (and the proxy in front of the server) must not wait for it. Its result is recorded on the scan when it is done.
    let ai = null;
    if (!scan) ai = await runIngestAiAnalysis({ tenderRowId: added.tenderRowId, currentUser: owner });
    if (scan) {
        await recordGemAgentRunTender({
            run_id: scan.run.id,
            page,
            tender_id: tenderId,
            kind: added.outcome === "added" ? "inserted" : "existing",
            note: added.outcome === "added" ? null : added.datesUpdated ? "Dates updated from the card" : null,
        });
        await createGemTenderScanFinds({
            gem_tender_id: added.tenderRowId,
            scan_run_id: scan.run.id,
            keyword: scan.item?.label,
            category_ids: categories.map((category) => category.id),
            is_new: added.outcome === "added",
        });
        queueAiAnalysis(async () => {
            const result = await runIngestAiAnalysis({ tenderRowId: added.tenderRowId, currentUser: owner });
            await recordGemAgentRunAi({ run_id: scan.run.id, gem_tender_row_id: added.tenderRowId, tender_id: tenderId, ai: result });
        });
        ai = { pending: true };
    }
    return {
        ok: true,
        outcome: added.outcome,
        tender_row_id: added.tenderRowId,
        tender_id: tenderId,
        dates_updated: !!added.datesUpdated,
        categories_linked: added.categoriesLinked || [],
        ai,
    };
}
