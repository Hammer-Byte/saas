/** Category phrases must be at least two words; a single word matches far too much text. */
export function isSingleWordPhrase(phrase) {
    return String(phrase || "").trim().split(/\s+/).filter(Boolean).length < 2;
}

export const SINGLE_WORD_PHRASE_ERROR = "A phrase must have at least two words";
