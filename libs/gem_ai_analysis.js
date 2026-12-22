import { getIstDateTime } from "./date.js";
import { AI_MODULES, runAiModulePrompt } from "./ai_platforms.js";
import { effectiveGemAiPromptTemplate, resolveGemAiPrompt, validateGemAiPromptTemplate } from "./gem_ai_prompt.js";

/** Only referenced by the AI_RULE_ID foreign key on the analysis tables; the prompt no longer reads the rule. */
export const GEM_AI_RULE_ID = 6;

const MAX_OUTPUT_TOKENS = 1500;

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

/**
 * Sends the whole prompt (the template with ${bid} and ${scope_documents} filled in) as one message. Returns
 * `{ status, description, action, raw_json, model, platform_slug, prompt, rawResponse, input_tokens, output_tokens }`.
 * Throws with a readable message on any failure.
 */
export async function analyzeGemTenderWithAi({ extractedText, promptTemplate }) {
    const template = effectiveGemAiPromptTemplate(promptTemplate);
    const templateError = validateGemAiPromptTemplate(template);
    if (templateError) throw new Error(templateError);
    if (!String(extractedText || "").trim()) throw new Error("The tender has no extracted text");
    const { prompt } = resolveGemAiPrompt({ template, extractedText });

    const result = await runAiModulePrompt({
        module: AI_MODULES.GEM_TENDER_ANALYSIS,
        system: "",
        user: prompt,
        maxTokens: MAX_OUTPUT_TOKENS,
        json: true,
    });
    if (!result) throw new Error("No usable AI platform/model is configured");
    const rawResponse = String(result.text || "");
    const parsed = parseJsonObject(rawResponse);
    const status = String(parsed?.status || "").trim();
    if (!status) {
        throw new Error(`Unparseable AI response: ${rawResponse.slice(0, 200)}`);
    }
    return {
        status,
        description: String(parsed?.description || "").trim(),
        action: GEM_AI_ACTIONS.includes(String(parsed?.action || "").trim().toLowerCase())
            ? String(parsed.action).trim().toLowerCase()
            : null,
        raw_json: JSON.stringify(parsed),
        model: `${result.platform_slug}/${result.model}`,
        platform_slug: result.platform_slug,
        prompt,
        rawResponse,
        input_tokens: result.input_tokens,
        output_tokens: result.output_tokens,
    };
}

/**
 * Whether a tender can be analysed manually (and re-run) from its AI analysis tab: it must be assigned and not
 * locked (and have text to analyse). The hourly job is separate: it takes unassigned, never-analysed tenders.
 * Returns { matches, reason }.
 */
export function checkGemTenderAiCriteria(tender) {
    const no = (reason) => ({ matches: false, reason });
    if (!(Number(tender.assignee_user_id) >= 1)) return no("it has no assignee");
    if (Number(tender.locked)) return no("it is locked");
    if (!String(tender.extracted_text || "").trim()) return no("it has no extracted text");
    return { matches: true, reason: "" };
}

/**
 * Whether a tender falls inside the hourly job's criteria (AI analysis tab): no assignee, still active, has
 * text, bid ending within the saved window. Used for tenders added through "Add tenders". { matches, reason }.
 */
export function checkGemTenderAiJobCriteria(tender, settings) {
    const no = (reason) => ({ matches: false, reason });
    if (!String(tender.extracted_text || "").trim()) return no("it has no extracted text");
    if (Number(tender.missed) || Number(tender.unattended) || Number(tender.hidden)) {
        return no("it is missed, unattended or hidden");
    }
    if (Number(tender.assignee_user_id) >= 1) return no("it already has an assignee");
    const dayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const from = getIstDateTime(new Date(now + Number(settings.ends_from_days) * dayMs));
    const until = getIstDateTime(new Date(now + Number(settings.ends_within_days) * dayMs));
    const ends = String(tender.end_date_time || "");
    if (!ends || !(ends > from && ends <= until)) {
        return no(`its bid does not end within ${settings.ends_from_days} to ${settings.ends_within_days} days`);
    }
    return { matches: true, reason: "" };
}
