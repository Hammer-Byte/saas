import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_SCAN_STATUSES, GEM_TENDER_SCAN_TYPES } from "../constants.js";
import { getGemAiAnalysisSetting } from "../db/gem_ai_analysis_settings.js";
import { countGemTendersForAiScan, getGemTendersForAiScan } from "../db/gem_tender_ai_analyses.js";
import { createGemTenderAiBatch, createGemTenderAiBatchItem } from "../db/gem_tender_ai_batches.js";
import { getAllGemTenderCategories } from "../db/gem_tender_categories.js";
import {
    createGemTenderScanRun,
    getGemTenderScanRunById,
    updateGemTenderScanRunById,
} from "../db/gem_tender_scan_runs.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import { AI_MODULES, resolveAiModule } from "../libs/ai_platforms.js";
import { getIstDateTime } from "../libs/date.js";
import { clearGemScanStop, isGemScanStopRequested } from "../libs/gem_scan_runner.js";
import { parseGemScanDateRange } from "../libs/gem_scan_dates.js";
import { getUserContextById } from "./authentication.js";
import { canUseGemTenders } from "./gem_tenders.js";
import { MAX_AI_SCAN_TENDERS } from "./gem_ai_analysis.js";
import { analyzeAndRecordGemTender } from "./gem_tender_ai_analysis.js";
import {
    GEM_SCANNER_FEATURES,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

// AI scans run one after another (the next waits as "Queued"); GeM scans have their own queue,
// so a GeM scan and an AI scan can run at the same time.
let aiQueueTail = Promise.resolve();
let aiQueueDepth = 0;

async function runAiScan({ runId, tenders, settings, currentUser, criteria }) {
    let analyzed = 0;
    let failed = 0;
    let skipped = 0;
    let stopped = false;
    try {
        await updateGemTenderScanRunById({ id: runId, status: GEM_TENDER_SCAN_STATUSES.RUNNING });
        const groupSize = Math.max(1, Number(settings.parallel_count) || 5);
        const processTender = async (picked, index) => {
            const item = {
                run_id: runId,
                position: index + 1,
                gem_tender_row_id: picked.id,
                tender_id: picked.tender_id,
            };
            try {
                const tender = await getGemTenderById({ id: picked.id });
                const recorded = await analyzeAndRecordGemTender({
                    tender,
                    promptTemplate: settings.prompt_template,
                    currentUser,
                });
                if (recorded.skipped) {
                    await createGemTenderAiBatchItem({
                        ...item,
                        outcome: "skipped",
                        error_message: recorded.reason,
                    });
                    skipped += 1;
                    return;
                }
                const { analysis, actionNote, actionApplied } = recorded;
                await createGemTenderAiBatchItem({
                    ...item,
                    outcome: "analyzed",
                    status: analysis.status,
                    description: [analysis.description, actionNote].filter(Boolean).join("\n"),
                    action: analysis.action,
                    action_applied: actionApplied,
                    input_tokens: analysis.input_tokens,
                    output_tokens: analysis.output_tokens,
                });
                analyzed += 1;
            } catch (error) {
                logger.error(`gem ai scan ${picked.tender_id}: ${error}`);
                await createGemTenderAiBatchItem({
                    ...item,
                    outcome: "failed",
                    error_message: String(error?.message || error),
                });
                failed += 1;
            }
        };
        // A group is sent together; the next group starts once every tender in it has finished.
        for (let start = 0; start < tenders.length; start += groupSize) {
            if (isGemScanStopRequested(runId)) {
                stopped = true;
                break;
            }
            await Promise.all(
                tenders.slice(start, start + groupSize).map((picked, offset) => processTender(picked, start + offset)),
            );
            await updateGemTenderScanRunById({
                id: runId,
                status: isGemScanStopRequested(runId)
                    ? GEM_TENDER_SCAN_STATUSES.STOPPING
                    : GEM_TENDER_SCAN_STATUSES.RUNNING,
                tender_count: analyzed,
            });
        }
        const notStarted = tenders.length - analyzed - failed - skipped;
        await updateGemTenderScanRunById({
            id: runId,
            status: stopped
                ? GEM_TENDER_SCAN_STATUSES.STOPPED
                : !failed
                  ? GEM_TENDER_SCAN_STATUSES.COMPLETED
                  : analyzed
                    ? GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS
                    : GEM_TENDER_SCAN_STATUSES.FAILED,
            tender_count: analyzed,
            error_message: stopped
                ? `Stopped by user — ${analyzed} analyzed, ${failed} failed, ${notStarted} not started`
                : failed
                  ? `${failed} of ${tenders.length} tender(s) failed`
                  : null,
            finished_on: getIstDateTime(),
        });
        logger.info(`gem ai scan #${runId}: ${analyzed}/${tenders.length} analyzed (${criteria})`);
    } catch (error) {
        logger.error(`gem ai scan #${runId} failed: ${error}`);
        await updateGemTenderScanRunById({
            id: runId,
            status: GEM_TENDER_SCAN_STATUSES.FAILED,
            tender_count: analyzed,
            error_message: String(error?.message || error),
            finished_on: getIstDateTime(),
        });
    } finally {
        clearGemScanStop(runId);
    }
}

/** A queued AI scan picks its tenders only when its turn comes, so an earlier run's work is never repeated. */
async function runQueuedAiScan({ runId, count, range, requestedCategoryIds, currentUser }) {
    try {
        if (isGemScanStopRequested(runId)) {
            await updateGemTenderScanRunById({
                id: runId,
                status: GEM_TENDER_SCAN_STATUSES.STOPPED,
                error_message: "Stopped by user before it started",
                finished_on: getIstDateTime(),
            });
            clearGemScanStop(runId);
            return;
        }
        const settings = await getGemAiAnalysisSetting();
        const tenders = await getGemTendersForAiScan({
            count,
            date_from: range.start,
            date_to: range.end,
            tender_category_ids: requestedCategoryIds,
        });
        if (!tenders.length) {
            await updateGemTenderScanRunById({
                id: runId,
                status: GEM_TENDER_SCAN_STATUSES.COMPLETED,
                keyword_count: 0,
                error_message: "No tenders matched when this run started (an earlier run may have analysed them)",
                finished_on: getIstDateTime(),
            });
            return;
        }
        await updateGemTenderScanRunById({ id: runId, keyword_count: tenders.length });
        await runAiScan({
            runId,
            tenders,
            settings,
            currentUser,
            criteria: `${range.start} → ${range.end}`,
        });
    } catch (error) {
        logger.error(`gem ai scan #${runId} could not start: ${error}`);
        await updateGemTenderScanRunById({
            id: runId,
            status: GEM_TENDER_SCAN_STATUSES.FAILED,
            error_message: String(error?.message || error),
            finished_on: getIstDateTime(),
        });
    }
}

/** Scan button on the AI analysis tab: picks tenders for the chosen bid-end dates / categories and analyses them. */
export async function startGemAiAnalysisScan({ body, cookie, set }) {
    const currentUser = await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.AI_MODEL],
    });
    if (!currentUser) return { ...scannerAuthError(set), processing: false };

    const range = parseGemScanDateRange({ start: body.date_from, end: body.date_to });
    if (!range.ok) {
        set.status = 400;
        return { error: range.error, processing: false };
    }
    if (body.count < 1 || body.count > MAX_AI_SCAN_TENDERS) {
        set.status = 400;
        return {
            error: `Tenders to scan must be between 1 and ${MAX_AI_SCAN_TENDERS}`,
            processing: false,
        };
    }

    const requestedCategoryIds = [...new Set(body.tender_category_ids || [])];
    let categoryNames = [];
    if (requestedCategoryIds.length) {
        const known = new Map(
            ((await getAllGemTenderCategories()) ?? []).map((category) => [
                Number(category.id),
                category.name,
            ]),
        );
        const unknown = requestedCategoryIds.filter((id) => !known.has(Number(id)));
        if (unknown.length) {
            set.status = 400;
            return { error: "One of the chosen categories no longer exists", processing: false };
        }
        categoryNames = requestedCategoryIds.map((id) => known.get(Number(id)));
    }

    // "Run as": the chosen user gets the tenders, the activity log entries and the applied decisions.
    let runAsUser = currentUser;
    if (body.run_as_user_id && Number(body.run_as_user_id) !== Number(currentUser.id)) {
        runAsUser = await getUserContextById({ id: body.run_as_user_id });
        if (!runAsUser) {
            set.status = 400;
            return { error: "The user chosen to run as is not an active user", processing: false };
        }
        if (!canUseGemTenders(runAsUser)) {
            set.status = 400;
            return { error: `${runAsUser.full_name || runAsUser.email} cannot work on GEM tenders`, processing: false };
        }
    }

    const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
    if (!resolved) {
        set.status = 400;
        return {
            error: "Choose an AI platform and model (with an API key) and save before scanning",
            processing: false,
        };
    }
    try {
        const settings = await getGemAiAnalysisSetting();
        const tenders = await getGemTendersForAiScan({
            count: body.count,
            date_from: range.start,
            date_to: range.end,
            tender_category_ids: requestedCategoryIds,
        });
        const matching = await countGemTendersForAiScan({
            date_from: range.start,
            date_to: range.end,
            tender_category_ids: requestedCategoryIds,
        });
        if (!tenders.length) {
            set.status = 404;
            return {
                error: "No tenders match: they must be unassigned, never AI-analyzed, active, with text, ending in that date range" +
                    (requestedCategoryIds.length ? " and in the chosen categories" : ""),
                processing: false,
            };
        }

        const runId = await createGemTenderScanRun({
            scan_type: GEM_TENDER_SCAN_TYPES.AI_ANALYSIS,
            keyword_count: tenders.length,
            created_by: runAsUser.id,
            date_start: range.start,
            date_end: range.end,
        });
        if (!runId) {
            set.status = 500;
            return { error: "Failed to create the scan run", processing: false };
        }
        await createGemTenderAiBatch({
            run_id: runId,
            model: `${resolved.platform.slug}/${resolved.model}`,
            settings_json: JSON.stringify({
                count: body.count,
                date_from: range.start,
                date_to: range.end,
                categories: categoryNames,
                parallel_count: settings.parallel_count,
                matching,
                triggered_by: runAsUser.id === currentUser.id ? null : currentUser.full_name || currentUser.email,
            }),
        });

        // Runs in the background, one AI scan at a time; progress and results show in Scanner → History.
        const waitingBehind = aiQueueDepth > 0;
        aiQueueDepth += 1;
        aiQueueTail = aiQueueTail
            .then(() =>
                runQueuedAiScan({
                    runId,
                    count: body.count,
                    range,
                    requestedCategoryIds,
                    currentUser: runAsUser,
                }),
            )
            .catch((error) => logger.error(`gem ai scan queue error: ${error}`))
            .finally(() => {
                aiQueueDepth -= 1;
            });

        set.status = 202;
        return {
            message: waitingBehind
                ? `Another AI analysis scan is running, so this one is queued (${tenders.length} tender(s) match now; they are picked when it starts). Follow it in History.`
                : `AI analysis scan started for ${tenders.length} tender(s)` +
                  (tenders.length >= body.count ? ` (of ${matching} that match)` : ` (all that match; you asked for ${body.count})`) +
                  ". Follow it in History.",
            processing: true,
            picked: tenders.length,
            run: await getGemTenderScanRunById({ id: runId }),
        };
    } catch (error) {
        logger.error(`startGemAiAnalysisScan: ${error}`);
        set.status = 500;
        return { error: "Failed to start the AI analysis scan", processing: false };
    }
}
