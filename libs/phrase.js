/**
 * Category phrases must have at least two words; a single word matches far too much text.
 * Words are counted the way matching splits them: spaces, commas and other punctuation separate words.
 */
export function isSingleWordPhrase(phrase) {
    const words = new Set(
        String(phrase || "")
            .toLowerCase()
            .split(/[^\p{L}\p{N}]+/u)
            .filter(Boolean),
    );
    return words.size < 2;
}

export const SINGLE_WORD_PHRASE_ERROR = "A phrase must have at least two words";
