import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_SCAN_STATUSES, GEM_TENDER_SCAN_TYPES } from "../constants.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import { getAiRuleById } from "../db/ai_rules.js";
import { getGemAiAnalysisSetting } from "../db/gem_ai_analysis_settings.js";
import {
    createGemTenderAiAnalysis,
    getGemTendersForAiAnalysis,
} from "../db/gem_tender_ai_analyses.js";
import { createGemTenderAiAnalysisRun } from "../db/gem_tender_ai_analysis_runs.js";
import { createGemTenderAiBatch, createGemTenderAiBatchItem } from "../db/gem_tender_ai_batches.js";
import { createGemTenderScanRun, updateGemTenderScanRunById } from "../db/gem_tender_scan_runs.js";
import { AI_MODULES, resolveAiModule } from "./ai_platforms.js";
import { getUserById } from "../db/users.js";
import { applyGemTenderAiAction } from "../services/gem_tenders.js";
import { getIstDateTime } from "./date.js";
import { GEM_AI_RULE_ID as AI_RULE_ID, analyzeGemTenderWithAi } from "./gem_ai_analysis.js";

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

let cycleRunning = false;

async function runAiAnalysisCycle() {
    if (cycleRunning) return;
    cycleRunning = true;
    try {
        const settings = await getGemAiAnalysisSetting();
        if (!Number(settings.enabled)) return;

        const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
        if (!resolved) return;
        const rule = await getAiRuleById({ id: AI_RULE_ID });
        const ruleText = String(rule?.body || "").trim();
        if (!ruleText) return;

        const tenders = await getGemTendersForAiAnalysis({
            batch_size: Number(settings.batch_size),
            untouched: settings.untouched,
            unassigned: settings.unassigned,
            ends_from_days: Number(settings.ends_from_days),
            ends_within_days: Number(settings.ends_within_days),
        });
        if (!tenders.length) return;

        const runId = await createGemTenderScanRun({
            scan_type: GEM_TENDER_SCAN_TYPES.AI_ANALYSIS,
            keyword_count: tenders.length,
        });
        if (!runId) return;
        await updateGemTenderScanRunById({ id: runId, status: GEM_TENDER_SCAN_STATUSES.RUNNING });
        await createGemTenderAiBatch({
            run_id: runId,
            model: `${resolved.platform.slug}/${resolved.model}`,
            settings_json: JSON.stringify({
                apply_action: !!Number(settings.apply_action),
                batch_size: Number(settings.batch_size),
                untouched: settings.untouched,
                unassigned: settings.unassigned,
                ends_from_days: Number(settings.ends_from_days),
                ends_within_days: Number(settings.ends_within_days),
            }),
        });

        // Decisions are recorded as the user who last saved the settings.
        const actingUser =
            Number(settings.apply_action) && Number(settings.updated_by) >= 1
                ? await getUserById({ id: Number(settings.updated_by) })
                : null;

        let analyzed = 0;
        let failed = 0;
        for (const [index, tender] of tenders.entries()) {
            try {
                const analysis = await analyzeGemTenderWithAi({
                    extractedText: tender.extracted_text,
                    ruleText,
                });
                await createGemTenderAiAnalysis({
                    tender_id: tender.id,
                    ai_rule_id: AI_RULE_ID,
                    model: analysis.model,
                    status: analysis.status,
                    description: analysis.description,
                    raw_json: analysis.raw_json,
                });
                await createGemTenderAiAnalysisRun({
                    tender_id: tender.id,
                    ai_rule_id: AI_RULE_ID,
                    model: analysis.model,
                    platform: analysis.platform_slug,
                    status: analysis.status,
                    description: analysis.description,
                    action: analysis.action,
                    system_prompt: analysis.systemPrompt,
                    user_prompt: analysis.userPrompt,
                    raw_response: analysis.rawResponse,
                    input_tokens: analysis.input_tokens,
                    output_tokens: analysis.output_tokens,
                });
                let actionNote = "";
                if (actingUser && analysis.action) {
                    try {
                        const gemTender = await getGemTenderById({ id: tender.id });
                        const action = await applyGemTenderAiAction({
                            gemTender,
                            choice: analysis.action,
                            comment: analysis.description,
                            currentUser: actingUser,
                            claim: false,
                        });
                        actionNote = `Action: ${action.message}`;
                    } catch (error) {
                        logger.error(`gem ai action ${tender.tender_id}: ${error}`);
                        actionNote = "Action: could not be applied";
                    }
                }
                await createGemTenderAiBatchItem({
                    run_id: runId,
                    position: index + 1,
                    gem_tender_row_id: tender.id,
                    tender_id: tender.tender_id,
                    outcome: "analyzed",
                    status: analysis.status,
                    description: [analysis.description, actionNote].filter(Boolean).join("\n"),
                });
                analyzed += 1;
            } catch (error) {
                logger.error(`gem ai analysis ${tender.tender_id}: ${error}`);
                await createGemTenderAiBatchItem({
                    run_id: runId,
                    position: index + 1,
                    gem_tender_row_id: tender.id,
                    tender_id: tender.tender_id,
                    outcome: "failed",
                    error_message: String(error?.message || error),
                });
                failed += 1;
            }
        }

        await updateGemTenderScanRunById({
            id: runId,
            status: !failed
                ? GEM_TENDER_SCAN_STATUSES.COMPLETED
                : analyzed
                  ? GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS
                  : GEM_TENDER_SCAN_STATUSES.FAILED,
            tender_count: analyzed,
            error_message: failed ? `${failed} of ${tenders.length} tender(s) failed` : null,
            finished_on: getIstDateTime(),
        });
        logger.info(`gem ai analysis batch #${runId}: ${analyzed}/${tenders.length} analyzed`);
    } finally {
        cycleRunning = false;
    }
}

export function startGemAiAnalysisWatcher() {
    runAiAnalysisCycle().catch((error) => {
        logger.error(`startGemAiAnalysisWatcher initial: ${error}`);
    });
    setInterval(() => {
        runAiAnalysisCycle().catch((error) => {
            logger.error(`startGemAiAnalysisWatcher tick: ${error}`);
        });
    }, CHECK_INTERVAL_MS);
}
