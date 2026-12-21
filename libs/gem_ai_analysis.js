import { getIstDateTime } from "./date.js";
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

    const systemPrompt = `${rule}\n\n${OUTPUT_INSTRUCTION}`;
    const result = await runAiModulePrompt({
        module: AI_MODULES.GEM_TENDER_ANALYSIS,
        system: systemPrompt,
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
        raw_json: JSON.stringify({ ...parsed, _prompt: systemPrompt }),
        model: `${result.platform_slug}/${result.model}`,
    };
}

/**
 * Whether a tender falls inside the AI analysis criteria (AI analysis tab). The hourly job selects the same
 * tenders in SQL; the manual button on a tender uses this. Returns { matches, reason }.
 */
export function checkGemTenderAiCriteria(tender, settings) {
    const no = (reason) => ({ matches: false, reason });
    if (!String(tender.extracted_text || "").trim()) return no("it has no extracted text");
    if (Number(tender.missed) || Number(tender.unattended) || Number(tender.hidden)) {
        return no("it is missed, unattended or hidden");
    }

    const untouched = !(Number(tender.assignee_user_id) >= 1);
    if (settings.untouched === "yes" && !untouched) return no("it already has an assignee");
    if (settings.untouched === "no" && untouched) return no("it has no assignee");

    const undecided =
        !Number(tender.eligible) &&
        !Number(tender.probably_eligible) &&
        !Number(tender.ineligible) &&
        !Number(tender.in_scope) &&
        !Number(tender.out_of_scope) &&
        !Number(tender.requires_review);
    if (settings.unassigned === "yes" && !undecided) return no("it already has an eligibility/scope status");
    if (settings.unassigned === "no" && undecided) return no("it has no eligibility/scope status yet");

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
