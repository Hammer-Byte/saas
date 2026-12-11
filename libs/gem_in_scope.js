import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_ELIGIBILITY_CHOICES } from "../constants.js";
import { createGemTenderActivity } from "../db/gem_tender_activities.js";
import { createGemTenderComment } from "../db/gem_tender_comments.js";
import { updateGemTenderById } from "../db/gem_tenders.js";
import { eligibilityLabel, eligibilityPatch } from "./gem_tender_eligibility.js";

/**
 * Split text into lowercase words joined by single spaces. Anything that is not a letter or digit
 * (spaces, \n, \r, tabs, punctuation, brackets, hyphens...) is a separator, so
 * "Replacement of (Cement)-based\r\nitems" -> "replacement of cement based items".
 */
function normalizePhraseText(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

/**
 * Prepare saved phrases once per scan: [{ phrase, needle }].
 * Accepts DB rows or plain strings; blank entries are dropped.
 */
export function prepareInScopePhrases(phrases = []) {
    const prepared = [];
    for (const item of phrases || []) {
        const phrase = String((item && typeof item === "object" ? item.phrase : item) || "")
            .trim()
            .replace(/\s+/g, " ");
        const needle = normalizePhraseText(phrase);
        if (needle) prepared.push({ phrase, needle });
    }
    return prepared;
}

/**
 * Every saved in scope phrase found in the PDF text (catalog order). The whole phrase must appear
 * (all its words, next to each other) as whole words, case-insensitive:
 * "website development" matches "Website\nDevelopment" but not "redevelopment of website".
 */
export function findAllInScopePhrases(pdfText, phrases) {
    const prepared = Array.isArray(phrases) && phrases.length && phrases[0]?.needle
        ? phrases
        : prepareInScopePhrases(phrases);
    if (!prepared.length) return [];
    const haystack = normalizePhraseText(pdfText);
    if (!haystack) return [];
    // Padding with spaces makes the check whole-word: " development " never matches "redevelopment".
    const padded = ` ${haystack} `;
    return prepared
        .filter((item) => padded.includes(` ${item.needle} `))
        .map((item) => item.phrase);
}

/**
 * First saved in scope phrase found in the PDF text, or null.
 */
export function findInScopePhrase(pdfText, phrases) {
    const hits = findAllInScopePhrases(pdfText, phrases);
    return hits.length ? hits[0] : null;
}

export const NO_IN_SCOPE_PHRASE_REASON = "No in scope phrase was found in the tender document";

/**
 * Mark a freshly inserted tender out of scope the way a person would
 * (flags + lock, comment, activity log), attributed to the user who started the scan.
 * Returns true on success.
 */
export async function markTenderOutOfScopeFromScan({ tenderRowId, userId }) {
    const id = Number(tenderRowId);
    const actorId = Number(userId);
    if (!(id >= 1) || !(actorId >= 1)) return false;

    try {
        const patch = eligibilityPatch({ choice: GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE });
        await updateGemTenderById({ id, ...patch });

        await createGemTenderComment({
            gem_tender_id: id,
            user_id: actorId,
            comment: `${NO_IN_SCOPE_PHRASE_REASON}, so it was marked out of scope.`,
            kind: GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE,
        });
        for (const activity of [
            `Changed eligibility from ${eligibilityLabel(null)} to ${eligibilityLabel(
                GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE,
            )}`,
            `Locked tender: ${patch.lock_message}`,
            `Added comment: "${NO_IN_SCOPE_PHRASE_REASON}, so it was marked out of scope."`,
        ]) {
            await createGemTenderActivity({ gem_tender_id: id, user_id: actorId, activity });
        }
        return true;
    } catch (error) {
        logger.error(`markTenderOutOfScopeFromScan #${id}: ${error}`);
        return false;
    }
}
