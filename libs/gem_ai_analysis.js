import { AI_MODULES, runAiModulePrompt } from "./ai_platforms.js";

/** The AI rule (AI Rule Engine) holding the tender analysis criteria. */
export const GEM_AI_RULE_ID = 6;

const MAX_TENDER_CHARS = 60000;
const MAX_OUTPUT_TOKENS = 1500;

const OUTPUT_INSTRUCTION = `---
Analyze the tender document provided by the user against the rules above.
Respond ONLY with valid JSON (no markdown, no code fences):
{"status":"<your assessment>","description":"<brief reason, based on the rules above>","action":"<decision>"}
"action" is the decision to record on the tender and must be exactly one of:
eligible, probably_eligible, in_scope, ineligible, out_of_scope, requires_review, none.
Use "none" when the rules above do not give a clear decision.`;

export const GEM_AI_ACTIONS = [
    "eligible",
    "probably_eligible",
    "in_scope",
    "ineligible",
    "out_of_scope",
    "requires_review",
];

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

/** Returns { status, description, raw_json, model }. Throws with a readable message on any failure. */
export async function analyzeGemTenderWithAi({ extractedText, ruleText }) {
    const rule = String(ruleText || "").trim();
    const tenderText = String(extractedText || "").trim().slice(0, MAX_TENDER_CHARS);
    if (!rule) throw new Error("The AI rule body is empty");
    if (!tenderText) throw new Error("The tender has no extracted text");

    const result = await runAiModulePrompt({
        module: AI_MODULES.GEM_TENDER_ANALYSIS,
        system: `${rule}\n\n${OUTPUT_INSTRUCTION}`,
        user: tenderText,
        maxTokens: MAX_OUTPUT_TOKENS,
        json: true,
    });
    if (!result) throw new Error("No usable AI platform/model is configured");
    const parsed = parseJsonObject(result.text);
    const status = String(parsed?.status || "").trim();
    if (!status) {
        throw new Error(`Unparseable AI response: ${String(result.text).slice(0, 200)}`);
    }
    return {
        status,
        description: String(parsed?.description || "").trim(),
        action: GEM_AI_ACTIONS.includes(String(parsed?.action || "").trim().toLowerCase())
            ? String(parsed.action).trim().toLowerCase()
            : null,
        raw_json: JSON.stringify(parsed),
        model: `${result.platform_slug}/${result.model}`,
    };
}
