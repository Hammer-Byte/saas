import { logger } from "@hammerbyte/utils";
import { AI_MODULES, runAiModulePrompt } from "./ai_platforms.js";

const MAX_TENDER_CHARS = 60000;
const MAX_OUTPUT_TOKENS = 1500;

const OUTPUT_INSTRUCTION = `---
Analyze the tender document provided by the user against the rules above.
Respond ONLY with valid JSON (no markdown, no code fences):
{"status":"<your assessment>","description":"<brief reason, based on the rules above>"}`;

function parseJsonObject(text) {
    const raw = String(text || "").trim();
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
        const parsed = JSON.parse(raw.slice(start, end + 1));
        return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
        return null;
    }
}

/** Returns { status, description, raw_json, model } or null when skipped/failed. */
export async function analyzeGemTenderWithAi({ extractedText, ruleText }) {
    const rule = String(ruleText || "").trim();
    const tenderText = String(extractedText || "").trim().slice(0, MAX_TENDER_CHARS);
    if (!rule || !tenderText) return null;

    try {
        const result = await runAiModulePrompt({
            module: AI_MODULES.GEM_TENDER_ANALYSIS,
            system: `${rule}\n\n${OUTPUT_INSTRUCTION}`,
            user: tenderText,
            maxTokens: MAX_OUTPUT_TOKENS,
            json: true,
        });
        if (!result) return null;
        const parsed = parseJsonObject(result.text);
        const status = String(parsed?.status || "").trim();
        if (!status) {
            logger.error(`gem ai analysis: unparseable response: ${result.text.slice(0, 300)}`);
            return null;
        }
        return {
            status,
            description: String(parsed?.description || "").trim(),
            raw_json: JSON.stringify(parsed),
            model: `${result.platform_slug}/${result.model}`,
        };
    } catch (error) {
        logger.error(`gem ai analysis: ${error}`);
        return null;
    }
}
