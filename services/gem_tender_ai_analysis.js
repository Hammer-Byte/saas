import { getAiRuleById } from "../db/ai_rules.js";
import { upsertGemTenderAiAnalysis } from "../db/gem_tender_ai_analyses.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import { AI_MODULES, resolveAiModule } from "../libs/ai_platforms.js";
import { GEM_AI_RULE_ID, analyzeGemTenderWithAi } from "../libs/gem_ai_analysis.js";
import { getCurrentUser } from "./authentication.js";
import { applyGemTenderAiAction, canUseGemTenders, logGemTenderActivity } from "./gem_tenders.js";

const runningTenderIds = new Set();

/** Runs the AI analysis for one tender right now, replacing any earlier result. */
export async function addGemTenderAiAnalysis({ params, cookie, set }) {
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

    const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
    if (!resolved) {
        set.status = 400;
        return { error: "No AI platform/model is configured for tender analysis (Scanner → History)" };
    }
    const rule = await getAiRuleById({ id: GEM_AI_RULE_ID });
    const ruleText = String(rule?.body || "").trim();
    if (!ruleText) {
        set.status = 400;
        return { error: "The tender analysis AI rule is empty (AI Rule Engine)" };
    }

    if (runningTenderIds.has(existingTender.id)) {
        set.status = 409;
        return { error: "An analysis is already running for this tender" };
    }
    runningTenderIds.add(existingTender.id);
    try {
        let analysis;
        try {
            analysis = await analyzeGemTenderWithAi({
                extractedText: existingTender.extracted_text,
                ruleText,
            });
        } catch (error) {
            set.status = 502;
            return { error: `AI analysis failed: ${error?.message || error}` };
        }

        const saved = await upsertGemTenderAiAnalysis({
            tender_id: existingTender.id,
            ai_rule_id: GEM_AI_RULE_ID,
            model: analysis.model,
            status: analysis.status,
            description: analysis.description,
            raw_json: analysis.raw_json,
        });
        if (!saved) {
            set.status = 500;
            return { error: "Could not save the analysis" };
        }
        await logGemTenderActivity({
            gem_tender_id: existingTender.id,
            user_id: currentUser.id,
            activity: `Ran AI analysis: ${analysis.status}`,
        });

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
