/**
 * Regex rules that cut standard GeM boilerplate out of the tender text before it is sent to the AI.
 * Rules run in id order on the bid text and on the scope documents' text separately. Each is a JS regex
 * (pattern + flags); a rule that does not compile is skipped, and the stored tender text is never changed.
 */

export const GEM_AI_EXCLUSION_FLAGS_PATTERN = /^[gimsu]{0,5}$/;

/** The standard GeM text found in every bid document. Page numbers go first so paragraphs split across pages match. */
export const DEFAULT_GEM_AI_TEXT_EXCLUSIONS = [
    {
        name: "Page numbers (3/7, 1 / 10)",
        pattern: String.raw`^\s*\d+\s*/\s*\d+\s*$`,
        flags: "gm",
    },
    {
        name: "GeM disclaimer: ATC introduction",
        pattern: String.raw`^/?\s*Disclaimer\s*\n[\s\S]*?without issuance of any prior notice or intimation\s*:-\s*$`,
        flags: "gm",
    },
    {
        name: "GeM disclaimer: clauses 1 to 14 that void a bid",
        pattern: String.raw`^1\. Publishing Custom / BOQ bids[\s\S]*?must not be done through ATC or Scope\s*\nof Work\.`,
        flags: "gm",
    },
    {
        name: "GeM disclaimer: representation window",
        pattern: String.raw`^Further, if any seller has any objection/grievance[\s\S]*?fails to reply to such representations\.`,
        flags: "gm",
    },
    {
        name: "GeM labour codes compliance",
        pattern: String.raw`^All GeM Sellers/Service Providers shall ensure full compliance[\s\S]*?applicable law\.`,
        flags: "gm",
    },
    {
        name: "GeM GTC governs the bid",
        pattern: String.raw`^/?\s*This Bid is (?:also )?governed by the[\s\S]*?(?:over-?\s?ride the conditions in the General Terms and Conditions\.|^/?\s*This Bid is also governed by the General Terms and Conditions\s*$)`,
        flags: "gm",
    },
    {
        name: "GeM GTC clause 26 (land border)",
        pattern: String.raw`^(?:26\s*\n)?[^\n]*In terms\s*\nof GeM GTC clause 26[\s\S]*?accordance with the laws\.`,
        flags: "gm",
    },
    {
        name: "Thank You footer",
        pattern: String.raw`^---\s*/?\s*Thank You\s*---\s*$`,
        flags: "gm",
    },
    {
        name: "MSE relaxation, turnover or experience (paragraph 1)",
        pattern: String.raw`^1\. If the bidder is a Micro or Small Enterprise[\s\S]*?eligibility for\s+Relaxation\.`,
        flags: "gm",
    },
    {
        name: "Startup relaxation, turnover or experience (paragraph 2)",
        pattern: String.raw`^2\. If the bidder is a DPIIT registered Startup[\s\S]*?eligibility for\s+Relaxation\.`,
        flags: "gm",
    },
    {
        name: "MSE purchase preference",
        pattern: String.raw`^\d+\. Purchase preference to Micro and Small Enterprises \(MSEs\)[\s\S]*?documents submitted\.`,
        flags: "gm",
    },
    {
        name: "MSE service provider L-1 rule",
        pattern: String.raw`^\d+\. If L-1 is not an MSE and MSE Service Provider[\s\S]*?acceptance of L1 bid price\.`,
        flags: "gm",
    },
    {
        name: "Estimated bid value note",
        pattern: String.raw`^\d+\. Estimated Bid Value indicated above[\s\S]*?Bid / RA process\.`,
        flags: "gm",
    },
    {
        name: "TReDS payment paragraph",
        pattern: String.raw`^/?\s*TReDS Payment Details[\s\S]*?at least one TReDS exchange in\s*\nwhich the buyer is registered\.`,
        flags: "gm",
    },
    {
        name: "Form lines: arbitration, mediation, RA, auto extension",
        pattern: String.raw`^/?\s*(?:Arbitration Clause|Mediation Clause|Bid to RA enabled|Number of Auto Extension count)[^\n]*$`,
        flags: "gm",
    },
];

/** Returns an error message, or null when the pattern/flags make a usable regex. */
export function validateGemAiTextExclusion({ pattern, flags }) {
    if (!String(pattern || "").trim()) return "The pattern is empty";
    if (!GEM_AI_EXCLUSION_FLAGS_PATTERN.test(String(flags || ""))) {
        return "Flags may only use g, i, m, s, u";
    }
    try {
        const regex = new RegExp(pattern, flags);
        if (regex.test("")) return "The pattern matches empty text, so it would match everywhere";
    } catch (error) {
        return `Invalid regular expression: ${error.message}`;
    }
    return null;
}

/** Removes every match of every rule (in order), then tidies the blank lines left behind. */
export function applyGemAiTextExclusions(text, exclusions = []) {
    let result = String(text || "");
    for (const rule of exclusions || []) {
        let regex;
        try {
            const flags = String(rule.flags || "");
            regex = new RegExp(rule.pattern, flags.includes("g") ? flags : `${flags}g`);
        } catch {
            continue;
        }
        result = result.replace(regex, "");
    }
    return result
        .split("\n")
        .map((line) => line.trimEnd())
        .filter((line, index, lines) => line || (index > 0 && lines[index - 1]))
        .join("\n")
        .trim();
}
