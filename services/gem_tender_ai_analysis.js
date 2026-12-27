import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_SCAN_STATUSES, GEM_TENDER_SCAN_TYPES } from "../constants.js";
import { saveAiContactsForGemTender } from "./gem_tender_contacts.js";
import { getActiveGemAiTextExclusions } from "../db/gem_ai_text_exclusions.js";
import { createGemTenderAiBatch, createGemTenderAiBatchItem } from "../db/gem_tender_ai_batches.js";
import { createGemTenderScanRun, updateGemTenderScanRunById } from "../db/gem_tender_scan_runs.js";
import { getIstDateTime } from "../libs/date.js";
import { upsertGemTenderAiAnalysis } from "../db/gem_tender_ai_analyses.js";
import {
    createGemTenderAiAnalysisRun,
    getAllGemTenderAiAnalysisRunsByTenderId,
} from "../db/gem_tender_ai_analysis_runs.js";
import { getAllGemTenderIds, getGemTenderById } from "../db/gem_tenders.js";
import { AI_MODULES, resolveAiModule } from "../libs/ai_platforms.js";
import {
    GEM_AI_RULE_ID,
    analyzeGemTenderWithAi,
    checkGemTenderAiCriteria,
    checkGemTenderAiJobCriteria,
    isGemTenderAiAnalysisDone,
} from "../libs/gem_ai_analysis.js";
import {
    effectiveGemAiPromptTemplate,
    resolveGemAiPrompt,
    validateGemAiPromptTemplate,
} from "../libs/gem_ai_prompt.js";
import { getGemAiAnalysisSetting } from "../db/gem_ai_analysis_settings.js";
import { getCurrentUser } from "./authentication.js";
import {
    applyGemTenderAiAction,
    canUseGemTenders,
    claimGemTenderForAiAction,
    logGemTenderActivity,
} from "./gem_tenders.js";

const runningTenderIds = new Set();

/** Returns the saved prompt template and the tender texts that fill its placeholders (no AI call). */
export async function getGemTenderAiAnalysisPreview({ params, cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized" };
    }
    if (!canUseGemTenders(currentUser)) {
        set.status = 403;
        return { error: "Missing authority" };
    }

    const existingTender = await getGemTenderById({ id: params.id });
    if (!existingTender) {
        set.status = 404;
        return { error: "Tender not found" };
    }
    if (!String(existingTender.extracted_text || "").trim()) {
        set.status = 400;
        return { error: "This tender has no extracted text" };
    }

    const previewCriteria = checkGemTenderAiCriteria(existingTender);
    if (!previewCriteria.matches) {
        set.status = 400;
        return { error: `AI analysis can't be run: ${previewCriteria.reason}` };
    }

    // Scans analyse every new tender right away; the button is only for a tender that has no AI result yet.
    if (isGemTenderAiAnalysisDone(await getAllGemTenderAiAnalysisRunsByTenderId({ tender_id: existingTender.id }))) {
        set.status = 409;
        return { error: "AI analysis is already done for this tender" };
    }

    const settings = await getGemAiAnalysisSetting();
    const promptTemplate = effectiveGemAiPromptTemplate(settings.prompt_template);
    const { bid, scope } = resolveGemAiPrompt({
        template: promptTemplate,
        extractedText: existingTender.extracted_text,
        exclusions: await getActiveGemAiTextExclusions(),
    });
    return { prompt_template: promptTemplate, bid_text: bid, scope_documents_text: scope };
}

/** Runs the AI analysis for one tender that has no AI result yet (a failed scan analysis, or an older tender). */
export async function addGemTenderAiAnalysis({ params, body, cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized" };
    }
    if (!canUseGemTenders(currentUser)) {
        set.status = 403;
        return { error: "Missing authority" };
    }

    const existingTender = await getGemTenderById({ id: params.id });
    if (!existingTender) {
        set.status = 404;
        return { error: "Tender not found" };
    }
    if (!String(existingTender.extracted_text || "").trim()) {
        set.status = 400;
        return { error: "This tender has no extracted text to analyse" };
    }

    const criteria = checkGemTenderAiCriteria(existingTender);
    if (!criteria.matches) {
        set.status = 400;
        return { error: `AI analysis can't be run: ${criteria.reason}` };
    }

    // Scans analyse every new tender right away; the button is only for a tender that has no AI result yet.
    if (isGemTenderAiAnalysisDone(await getAllGemTenderAiAnalysisRunsByTenderId({ tender_id: existingTender.id }))) {
        set.status = 409;
        return { error: "AI analysis is already done for this tender" };
    }

    const promptError = body?.prompt_template ? validateGemAiPromptTemplate(body.prompt_template) : null;
    if (promptError) {
        set.status = 400;
        return { error: promptError };
    }

    const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
    if (!resolved) {
        set.status = 400;
        return { error: "No AI platform/model is configured for tender analysis (Scanner → History)" };
    }
    if (runningTenderIds.has(existingTender.id)) {
        set.status = 409;
        return { error: "An analysis is already running for this tender" };
    }
    runningTenderIds.add(existingTender.id);
    try {
        // Manual runs show up in Scanner → History like AI scans (a batch of one).
        const runId = await createGemTenderScanRun({
            scan_type: GEM_TENDER_SCAN_TYPES.AI_ANALYSIS,
            keyword_count: 1,
            created_by: currentUser.id,
        });
        if (runId) {
            await updateGemTenderScanRunById({ id: runId, status: GEM_TENDER_SCAN_STATUSES.RUNNING });
            await createGemTenderAiBatch({
                run_id: runId,
                model: `${resolved.platform.slug}/${resolved.model}`,
                settings_json: JSON.stringify({ manual: true }),
            });
        }
        const finishRun = async ({ status, error_message = null, analyzed = 0 }) => {
            if (!runId) return;
            await updateGemTenderScanRunById({
                id: runId,
                status,
                tender_count: analyzed,
                error_message,
                finished_on: getIstDateTime(),
            });
        };

        let analysis;
        try {
            analysis = await analyzeGemTenderWithAi({
                extractedText: existingTender.extracted_text,
                promptTemplate:
                    body?.prompt_template || (await getGemAiAnalysisSetting()).prompt_template,
            });
        } catch (error) {
            const message = String(error?.message || error);
            if (runId) {
                await createGemTenderAiBatchItem({
                    run_id: runId,
                    position: 1,
                    gem_tender_row_id: existingTender.id,
                    tender_id: existingTender.tender_id,
                    outcome: "failed",
                    error_message: message,
                });
            }
            await finishRun({ status: GEM_TENDER_SCAN_STATUSES.FAILED, error_message: message });
            set.status = 502;
            return { error: `AI analysis failed: ${message}` };
        }

        const saved = await upsertGemTenderAiAnalysis({
            tender_id: existingTender.id,
            ai_rule_id: GEM_AI_RULE_ID,
            model: analysis.model,
            status: analysis.status,
            description: analysis.description,
            raw_json: analysis.raw_json,
        });
        await createGemTenderAiAnalysisRun({
            tender_id: existingTender.id,
            ai_rule_id: GEM_AI_RULE_ID,
            model: analysis.model,
            platform: analysis.platform_slug,
            status: analysis.status,
            description: analysis.description,
            action: analysis.action,
            system_prompt: null,
            user_prompt: analysis.prompt,
            raw_response: analysis.rawResponse,
            input_tokens: analysis.input_tokens,
            output_tokens: analysis.output_tokens,
        });
        if (!saved) {
            await finishRun({
                status: GEM_TENDER_SCAN_STATUSES.FAILED,
                error_message: "Could not save the analysis",
            });
            set.status = 500;
            return { error: "Could not save the analysis" };
        }
        await logGemTenderActivity({
            gem_tender_id: existingTender.id,
            user_id: currentUser.id,
            activity: `Ran AI analysis: ${analysis.status}`,
        });
        await saveContactsQuietly({ tender: existingTender, analysis, userId: currentUser.id });

        let action = { applied: false, message: "The AI made no decision to apply" };
        if (analysis.action) {
            try {
                action = await applyGemTenderAiAction({
                    gemTender: existingTender,
                    choice: analysis.action,
                    comment: analysis.description,
                    currentUser,
                });
            } catch (error) {
                action = { applied: false, message: `Could not apply the decision: ${error?.message || error}` };
            }
        }

        if (runId) {
            await createGemTenderAiBatchItem({
                run_id: runId,
                position: 1,
                gem_tender_row_id: existingTender.id,
                tender_id: existingTender.tender_id,
                outcome: "analyzed",
                status: analysis.status,
                description: [analysis.description, `Action: ${action.message}`]
                    .filter(Boolean)
                    .join("\n"),
                input_tokens: analysis.input_tokens,
                output_tokens: analysis.output_tokens,
            });
        }
        await finishRun({ status: GEM_TENDER_SCAN_STATUSES.COMPLETED, analyzed: 1 });

        set.status = 200;
        return {
            message: "AI analysis completed",
            analysis: {
                status: analysis.status,
                description: analysis.description,
                model: analysis.model,
                action: analysis.action,
            },
            action_applied: action.applied,
            action_message: action.message,
        };
    } finally {
        runningTenderIds.delete(existingTender.id);
    }
}

/** Contacts the AI returned are saved on the tender; a failure here never fails the analysis. */
async function saveContactsQuietly({ tender, analysis, userId }) {
    try {
        await saveAiContactsForGemTender({ tender, contacts: analysis.contacts, userId });
    } catch (error) {
        logger.error(`save AI contacts for tender #${tender.id}: ${error}`);
    }
}

/**
 * AI analysis + action for one tender, in this order (nothing changes if step 1 fails):
 * 1. call the AI (throws when there is no usable response: the tender is left untouched);
 * 2. assign the tender to `currentUser` (or require it to be theirs); otherwise `{ skipped, reason }`;
 * 3. store the analysis (+ run record, activity);
 * 4. apply the AI's decision.
 * `unlockScannerFlags` lets a tender the scan marked out of scope (locked, hidden) be acted on.
 */
export async function analyzeAndRecordGemTender({
    tender,
    promptTemplate,
    currentUser,
    unlockScannerFlags = false,
}) {
    const analysis = await analyzeGemTenderWithAi({
        extractedText: tender.extracted_text,
        promptTemplate,
    });

    const claim = await claimGemTenderForAiAction({
        gemTender: tender,
        currentUser,
        unlockScannerFlags,
    });
    if (!claim.ok) return { skipped: true, reason: `Not applied: ${claim.message}` };
    // Fresh copy: assignee / lock state changed above.
    const current = (await getGemTenderById({ id: tender.id })) || tender;

    await upsertGemTenderAiAnalysis({
        tender_id: current.id,
        ai_rule_id: GEM_AI_RULE_ID,
        model: analysis.model,
        status: analysis.status,
        description: analysis.description,
        raw_json: analysis.raw_json,
    });
    await createGemTenderAiAnalysisRun({
        tender_id: current.id,
        ai_rule_id: GEM_AI_RULE_ID,
        model: analysis.model,
        platform: analysis.platform_slug,
        status: analysis.status,
        description: analysis.description,
        action: analysis.action,
        system_prompt: null,
        user_prompt: analysis.prompt,
        raw_response: analysis.rawResponse,
        input_tokens: analysis.input_tokens,
        output_tokens: analysis.output_tokens,
    });
    await logGemTenderActivity({
        gem_tender_id: current.id,
        user_id: currentUser.id,
        activity: `Ran AI analysis: ${analysis.status}`,
    });
    await saveContactsQuietly({ tender: current, analysis, userId: currentUser.id });

    let actionNote = "Action: the AI made no decision to apply";
    let actionApplied = false;
    if (analysis.action) {
        try {
            const action = await applyGemTenderAiAction({
                gemTender: current,
                choice: analysis.action,
                comment: analysis.description,
                currentUser,
            });
            actionNote = `Action: ${action.message}`;
            // "Already marked the same" counts as done: the tender already is what the AI decided.
            actionApplied = !!(action.applied || action.already);
        } catch (error) {
            actionNote = `Action: could not be applied (${error?.message || error})`;
        }
    }
    return { analysis, actionNote, actionApplied };
}

/** Why AI analysis cannot run at all right now (no model configured), or null when it can. */
export async function getGemTenderAiSetupError() {
    const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
    return resolved
        ? null
        : "No AI platform/model is configured for tender analysis (Scanner → AI analysis)";
}

/**
 * "Add tenders" with the AI box ticked: each newly added tender (GeM bid number) that passes the AI scan's checks
 * (text, active, not owned by someone else) gets analysis + action as `currentUser`; the rest are skipped. Recorded as one AI run in History.
 * Never throws: the tenders are already added whatever happens here.
 */
export async function runGemTenderAiAnalysisForTenders({ tenderIds, currentUser, scanRunId = null }) {
    try {
        const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
        if (!resolved || !tenderIds?.length) return;
        const settings = await getGemAiAnalysisSetting();
        const rowIds = await getAllGemTenderIds();

        // Results go on the "Add tenders" run itself; only a run-less call (no scanRunId) gets its own AI run.
        const ownRun = !(Number(scanRunId) >= 1);
        const runId = ownRun
            ? await createGemTenderScanRun({
                  scan_type: GEM_TENDER_SCAN_TYPES.AI_ANALYSIS,
                  keyword_count: tenderIds.length,
                  created_by: currentUser.id,
              })
            : Number(scanRunId);
        if (!runId) return;
        if (ownRun) await updateGemTenderScanRunById({ id: runId, status: GEM_TENDER_SCAN_STATUSES.RUNNING });
        await createGemTenderAiBatch({
            run_id: runId,
            model: `${resolved.platform.slug}/${resolved.model}`,
            settings_json: JSON.stringify({ manual: true, source: "add_tender", scan_run_id: scanRunId }),
        });

        let analyzed = 0;
        let failed = 0;
        for (const [index, bidNumber] of tenderIds.entries()) {
            const position = index + 1;
            const rowId = rowIds.get(String(bidNumber));
            const item = { run_id: runId, position, gem_tender_row_id: rowId || null, tender_id: bidNumber };
            try {
                const tender = rowId ? await getGemTenderById({ id: rowId }) : null;
                if (!tender) throw new Error("Tender not found after adding");
                const criteria = checkGemTenderAiJobCriteria(tender, currentUser.id);
                if (!criteria.matches) {
                    await createGemTenderAiBatchItem({
                        ...item,
                        outcome: "skipped",
                        error_message: `Not analysed: ${criteria.reason}`,
                    });
                    continue;
                }
                const recorded = await analyzeAndRecordGemTender({
                    tender,
                    promptTemplate: settings.prompt_template,
                    currentUser,
                    unlockScannerFlags: true,
                });
                if (recorded.skipped) {
                    await createGemTenderAiBatchItem({
                        ...item,
                        outcome: "skipped",
                        error_message: recorded.reason,
                    });
                    continue;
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
                failed += 1;
                await createGemTenderAiBatchItem({
                    ...item,
                    outcome: "failed",
                    error_message: String(error?.message || error),
                });
            }
        }

        if (ownRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status: !failed
                    ? GEM_TENDER_SCAN_STATUSES.COMPLETED
                    : analyzed
                      ? GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS
                      : GEM_TENDER_SCAN_STATUSES.FAILED,
                tender_count: analyzed,
                error_message: failed ? `${failed} of ${tenderIds.length} tender(s) failed` : null,
                finished_on: getIstDateTime(),
            });
        }
    } catch (error) {
        logger.error(`runGemTenderAiAnalysisForTenders: ${error}`);
    }
}
