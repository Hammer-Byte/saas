import { getActiveGemAiTextExclusions } from "../db/gem_ai_text_exclusions.js";
import { AI_MODULES, resolveAiModule, runAiModulePrompt } from "./ai_platforms.js";
import { parseAiContacts } from "./gem_ai_contacts.js";
import { effectiveGemAiPromptTemplate, resolveGemAiPrompt, validateGemAiPromptTemplate } from "./gem_ai_prompt.js";

/** Only referenced by the AI_RULE_ID foreign key on the analysis tables; the prompt no longer reads the rule. */
export const GEM_AI_RULE_ID = 6;

// Generous: some models spend part of this on hidden reasoning, and a cut-off reply is unusable JSON.
const MAX_OUTPUT_TOKENS = 8000;

export const GEM_AI_ACTIONS = [
    "eligible",
    "probably_eligible",
    "in_scope",
    "ineligible",
    "out_of_scope",
    "requires_review",
];

/** Provider errors that mean "the prompt does not fit the model's context window". */
const PROMPT_TOO_LONG_PATTERN =
    /prompt is too long|context[_ ]length|maximum context|too many tokens|exceeds the (?:context|maximum)|input is too long|request too large/i;

async function promptTooLongAnalysis(message) {
    const sizes = message.match(/(\d[\d,]*)\s*tokens\s*>\s*(\d[\d,]*)/i);
    const detail = sizes ? ` (${sizes[1]} tokens, the model accepts ${sizes[2]})` : "";
    const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS).catch(() => null);
    const description = `The tender documents are too long for the AI model${detail}, so it could not be analysed. Please review it manually.`;
    return {
        status: "Too long for AI analysis",
        description,
        action: "requires_review",
        contacts: [],
        raw_json: JSON.stringify({ status: "Too long for AI analysis", description, action: "requires_review", error: message }),
        model: resolved ? `${resolved.platform.slug}/${resolved.model}` : "not sent",
        platform_slug: resolved?.platform?.slug ?? null,
        prompt: "(not stored: the prompt was too long for the AI model)",
        rawResponse: message,
        input_tokens: null,
        output_tokens: null,
    };
}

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
    const { prompt } = resolveGemAiPrompt({
        template,
        extractedText,
        exclusions: await getActiveGemAiTextExclusions(),
    });

    let result;
    try {
        result = await runAiModulePrompt({
            module: AI_MODULES.GEM_TENDER_ANALYSIS,
            system: "",
            user: prompt,
            maxTokens: MAX_OUTPUT_TOKENS,
            json: true,
        });
    } catch (error) {
        // A tender too big for the model cannot be analysed: send it to a person instead of failing the run.
        const message = String(error?.message || error);
        if (!PROMPT_TOO_LONG_PATTERN.test(message)) throw error;
        return await promptTooLongAnalysis(message);
    }
    if (!result) throw new Error("No usable AI platform/model is configured");
    const rawResponse = String(result.text || "");
    const parsed = parseJsonObject(rawResponse);
    const status = String(parsed?.status || "").trim();
    if (!status) {
        if (result.truncated) {
            throw new Error(
                `The AI reply was cut off at the ${MAX_OUTPUT_TOKENS}-token output limit, so it is not valid JSON` +
                    (result.output_tokens ? ` (${result.output_tokens} tokens used)` : ""),
            );
        }
        throw new Error(
            `Unparseable AI response (${rawResponse.length} characters): ${rawResponse.slice(0, 300)}` +
                (rawResponse.length > 300 ? "…" : ""),
        );
    }
    return {
        status,
        description: String(parsed?.description || "").trim(),
        action: GEM_AI_ACTIONS.includes(String(parsed?.action || "").trim().toLowerCase())
            ? String(parsed.action).trim().toLowerCase()
            : null,
        contacts: parseAiContacts(parsed?.contacts),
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
 * locked (and have text to analyse). The AI scan is separate: it takes unassigned, never-analysed tenders.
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
 * Whether a tender can go through AI analysis + action: it has text, is not missed/unattended, and is not
 * assigned to somebody other than `ownerUserId` (the user who added it). Returns { matches, reason }.
 */
export function checkGemTenderAiJobCriteria(tender, ownerUserId = null) {
    const no = (reason) => ({ matches: false, reason });
    if (!String(tender.extracted_text || "").trim()) return no("it has no extracted text");
    if (Number(tender.missed) || Number(tender.unattended)) return no("it is missed or unattended");
    const assigneeId = Number(tender.assignee_user_id);
    if (assigneeId >= 1 && Number(ownerUserId) >= 1 && assigneeId !== Number(ownerUserId)) {
        return no("it is assigned to someone else");
    }
    return { matches: true, reason: "" };
}

/**
 * True when the tender already has a real AI result. A reply that could not be analysed (prompt too long)
 * does not count, so the tender page still offers the button for it.
 */
export function isGemTenderAiAnalysisDone(analysisRuns) {
    return (analysisRuns || []).some((run) => run?.status && run.status !== "Too long for AI analysis");
}
