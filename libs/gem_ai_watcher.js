import { logger } from "@hammerbyte/utils";
import { getAiRuleById } from "../db/ai_rules.js";
import {
    createGemTenderAiAnalysis,
    getGemTendersForAiAnalysis,
} from "../db/gem_tender_ai_analyses.js";
import { AI_MODULES, isAiModuleConfigured } from "./ai_platforms.js";
import { analyzeGemTenderWithAi } from "./gem_ai_analysis.js";

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const BATCH_SIZE = 10;
const WITHIN_DAYS = 15;
const AI_RULE_ID = 6;

async function runAiAnalysisCycle() {
    if (!(await isAiModuleConfigured(AI_MODULES.GEM_TENDER_ANALYSIS))) return;

    const rule = await getAiRuleById({ id: AI_RULE_ID });
    const ruleText = String(rule?.body || "").trim();
    if (!ruleText) return;

    const tenders = await getGemTendersForAiAnalysis({ within_days: WITHIN_DAYS, limit: BATCH_SIZE });
    let analyzed = 0;
    for (const tender of tenders) {
        const analysis = await analyzeGemTenderWithAi({
            extractedText: tender.extracted_text,
            ruleText,
        });
        if (!analysis) continue;
        await createGemTenderAiAnalysis({
            tender_id: tender.id,
            ai_rule_id: AI_RULE_ID,
            model: analysis.model,
            status: analysis.status,
            description: analysis.description,
            raw_json: analysis.raw_json,
        });
        analyzed += 1;
    }
    if (tenders.length) {
        logger.info(`gem ai analysis: ${analyzed}/${tenders.length} tender(s) analyzed`);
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
