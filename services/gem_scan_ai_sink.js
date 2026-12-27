import { logger } from "@hammerbyte/utils";
import { getGemAiAnalysisSetting } from "../db/gem_ai_analysis_settings.js";
import { createGemTenderAiBatch, createGemTenderAiBatchItem, getGemTenderAiBatchByRunId } from "../db/gem_tender_ai_batches.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import { AI_MODULES, resolveAiModule } from "../libs/ai_platforms.js";
import { checkGemTenderAiJobCriteria } from "../libs/gem_ai_analysis.js";
import { getUserContextById } from "./authentication.js";
import { analyzeAndRecordGemTender } from "./gem_tender_ai_analysis.js";

/**
 * The instant AI scope check of a GeM scan. Every tender the scan adds is enqueued here and analysed in the
 * background (at most "sent at once" in parallel) while GeM scraping carries on. The result, the assignment and
 * the action all go to the user the scan runs as. Results are recorded on the scan run itself (History shows them per tender).
 *
 * Returns null when AI cannot run (no model configured, user inactive): the scan then simply adds tenders.
 */
export async function createGemScanAiSink({ scanRunId, userId, shouldStop = () => false }) {
    const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
    if (!resolved) {
        logger.info(`gem scan #${scanRunId}: no AI platform/model configured, tenders are added without AI scope check`);
        return null;
    }
    const currentUser = await getUserContextById({ id: userId });
    if (!currentUser) {
        logger.error(`gem scan #${scanRunId}: user #${userId} is not active, skipping AI scope check`);
        return null;
    }
    const settings = await getGemAiAnalysisSetting();
    const concurrency = Math.max(1, Number(settings.parallel_count) || 5);

    const waiting = [];
    let active = 0;
    let position = 0;
    let analyzed = 0;
    let failed = 0;
    let skipped = 0;
    let dropped = 0;
    let aiRunId = null;
    let aiRunPromise = null;
    let idleResolvers = [];

    // The AI results live inside the scan run itself: the batch row and its items point at the scan run.
    const ensureRun = () => {
        aiRunPromise ||= (async () => {
            // A retried scan is the same run: its batch is already there.
            if (!(await getGemTenderAiBatchByRunId({ run_id: scanRunId }))) {
                await createGemTenderAiBatch({
                    run_id: scanRunId,
                    model: `${resolved.platform.slug}/${resolved.model}`,
                    settings_json: JSON.stringify({ source: "gem_scan", parallel_count: concurrency }),
                });
            }
            aiRunId = scanRunId;
            return scanRunId;
        })();
        return aiRunPromise;
    };

    const notifyIdle = () => {
        if (active === 0 && waiting.length === 0) {
            for (const resolve of idleResolvers) resolve();
            idleResolvers = [];
        }
    };

    const processJob = async (job) => {
        const runId = await ensureRun();
        const item = {
            run_id: runId,
            position: job.position,
            gem_tender_row_id: job.tenderRowId,
            tender_id: job.tenderId,
        };
        try {
            const tender = await getGemTenderById({ id: job.tenderRowId });
            if (!tender) throw new Error("Tender not found after adding");
            const criteria = checkGemTenderAiJobCriteria(tender, currentUser.id);
            if (!criteria.matches) {
                await createGemTenderAiBatchItem({
                    ...item,
                    outcome: "skipped",
                    error_message: `Not analysed: ${criteria.reason}`,
                });
                skipped += 1;
                return;
            }
            const recorded = await analyzeAndRecordGemTender({
                tender,
                promptTemplate: settings.prompt_template,
                currentUser,
            });
            if (recorded.skipped) {
                await createGemTenderAiBatchItem({ ...item, outcome: "skipped", error_message: recorded.reason });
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
            logger.error(`gem scan #${scanRunId} AI ${job.tenderId}: ${error}`);
            await createGemTenderAiBatchItem({
                ...item,
                outcome: "failed",
                error_message: String(error?.message || error),
            }).catch(() => {});
            failed += 1;
        }
    };

    const pump = () => {
        while (active < concurrency && waiting.length) {
            if (shouldStop()) {
                dropped += waiting.length;
                waiting.length = 0;
                break;
            }
            const job = waiting.shift();
            active += 1;
            processJob(job)
                .catch((error) => logger.error(`gem scan AI worker: ${error}`))
                .finally(() => {
                    active -= 1;
                    pump();
                    notifyIdle();
                });
        }
        notifyIdle();
    };

    return {
        /** Queues one newly added tender; returns immediately. */
        enqueue({ tenderRowId, tenderId }) {
            if (!(Number(tenderRowId) >= 1)) return;
            position += 1;
            waiting.push({ tenderRowId: Number(tenderRowId), tenderId, position });
            pump();
        },
        /** Waits for the queue to empty; returns how the tenders went. */
        async finish() {
            if (active > 0 || waiting.length > 0) {
                await new Promise((resolve) => {
                    idleResolvers.push(resolve);
                    pump();
                });
            }
            return { analyzed, failed, skipped, dropped };
        },
    };
}
