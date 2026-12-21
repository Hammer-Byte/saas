/**
 * Strips what is not English from text: letters and marks of every non-Latin script (Hindi etc., which also arrive
 * garbled from PDF fonts) and replacement/control/private-use/zero-width characters. Punctuation, digits and symbols
 * such as ₹ stay. Runs of 5 or more spaces become 2. Lines left without a letter or digit are dropped.
 */
export function cleanExtractedText(text) {
    return String(text || "")
        .replace(/(?!\p{Script=Latin})[\p{L}\p{M}]|[\p{Cc}\p{Co}\p{Cs}\u200B-\u200F\u202A-\u202E\u2060\uFEFF\uFFFD]/gu, (char) =>
            char === "\n" || char === "\t" ? char : "",
        )
        .split("\n")
        .map((line) => line.replace(/[ \t\f\v]{5,}/g, "  ").trim())
        .filter((line) => /[A-Za-z0-9]/.test(line))
        .join("\n")
        .trim();
}
