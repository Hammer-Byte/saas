import { logger } from "@hammerbyte/utils";
import { getAllGemTenderAiAnalysisRunsByTenderId } from "../db/gem_tender_ai_analysis_runs.js";
import { getGemAiAnalysisSetting } from "../db/gem_ai_analysis_settings.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import { AI_MODULES, resolveAiModule } from "../libs/ai_platforms.js";
import { checkGemTenderAiJobCriteria, isGemTenderAiAnalysisDone } from "../libs/gem_ai_analysis.js";
import { addGemTenderFromFiles, parseGemCardDateTime } from "../libs/tenderer/gem_crawler.js";
import { analyzeAndRecordGemTender } from "./gem_tender_ai_analysis.js";
import { GEM_SCANNER_FEATURES, requireGemScannerAuthority, scannerAuthError } from "./gem_scanner_access.js";

const GEM_BID_NUMBER = /^GEM\/\d{4}\/B\/\d+$/i;

async function readUploadedFile(file) {
    return Buffer.from(await file.arrayBuffer());
}

/** The AI scope check every tender goes through; same rules as the scan's instant check. */
async function runIngestAiAnalysis({ tenderRowId, currentUser }) {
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
            action: recorded.analysis.action,
            applied: !!recorded.actionApplied,
            note: recorded.actionNote,
        };
    } catch (error) {
        logger.error(`API tender AI analysis ${tender.tender_id}: ${error}`);
        return { error: String(error?.message || error).slice(0, 300) };
    }
}

/** POST /api/gem-tenders/ingest: add a tender (bid + scope-of-work files) the way a scan would. */
export async function addGemTenderFromApi({ body, cookie, set }) {
    const currentUser = await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.START_SCAN],
    });
    if (!currentUser) return scannerAuthError(set);

    const tenderId = body.tender_id.trim().toUpperCase();
    if (!GEM_BID_NUMBER.test(tenderId)) {
        set.status = 400;
        return { error: "tender_id must look like GEM/2026/B/1234567" };
    }

    const bidBuffer = await readUploadedFile(body.bid_document);
    if (!bidBuffer.length || bidBuffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
        set.status = 400;
        return { error: "bid_document must be a PDF file" };
    }

    const cardDates = { start: null, end: null };
    for (const [key, field] of [
        ["start", "start_date_time"],
        ["end", "end_date_time"],
    ]) {
        if (!body[field]) continue;
        cardDates[key] = parseGemCardDateTime(body[field]);
        if (!cardDates[key]) {
            set.status = 400;
            return { error: `${field} must look like 27-12-2026 03:30 PM` };
        }
    }

    const categories = [];
    for (const rawId of String(body.category_ids || "").split(",")) {
        const text = rawId.trim();
        if (!text) continue;
        const category = /^\d+$/.test(text) ? await getGemTenderCategoryById({ id: Number(text) }) : null;
        if (!category) {
            set.status = 400;
            return { error: `Unknown category id "${text}"` };
        }
        categories.push({ id: Number(category.id), name: category.name, kind: category.kind });
    }

    const sowFiles = [body.sow_documents].flat().filter(Boolean);
    const specFiles = [];
    for (const file of sowFiles) {
        specFiles.push({ name: String(file.name || "").split(/[\\/]/).pop(), buffer: await readUploadedFile(file) });
    }

    const added = await addGemTenderFromFiles({
        tenderId,
        bidBuffer,
        specFiles,
        cardDates,
        categories,
        document: body.document_url || null,
        scanUserId: currentUser.id,
    });
    if (added.outcome === "busy") {
        set.status = 409;
        return { error: "This tender is being added right now" };
    }
    if (added.outcome === "failed") {
        set.status = 422;
        return { error: added.error || "The tender could not be added" };
    }

    const ai = await runIngestAiAnalysis({ tenderRowId: added.tenderRowId, currentUser });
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
