import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_ELIGIBILITY_CHOICES } from "../constants.js";
import { createGemTenderActivity } from "../db/gem_tender_activities.js";
import { createGemTenderComment } from "../db/gem_tender_comments.js";
import { updateGemTenderById } from "../db/gem_tenders.js";
import { eligibilityLabel, eligibilityPatch } from "./gem_tender_eligibility.js";

/** Lowercase and collapse every run of whitespace (incl. line breaks) to one space. */
export function normalizePhraseText(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * Prepare saved phrases once per scan: [{ phrase, needle }].
 * Accepts DB rows or plain strings; blank entries are dropped.
 */
export function prepareOutOfScopePhrases(phrases = []) {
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

/** First saved phrase found in the PDF text (case-insensitive contains), or null. */
export function findOutOfScopePhrase(pdfText, phrases) {
    const prepared = Array.isArray(phrases) && phrases.length && phrases[0]?.needle
        ? phrases
        : prepareOutOfScopePhrases(phrases);
    if (!prepared.length) return null;
    const haystack = normalizePhraseText(pdfText);
    if (!haystack) return null;
    const hit = prepared.find((item) => haystack.includes(item.needle));
    return hit ? hit.phrase : null;
}

/**
 * Mark a freshly inserted tender out of scope the way a person would
 * (flags + lock, comment, activity log), attributed to the user who started the scan.
 * Returns true on success.
 */
export async function markTenderOutOfScopeFromScan({ tenderRowId, userId, phrase }) {
    const id = Number(tenderRowId);
    const actorId = Number(userId);
    if (!(id >= 1) || !(actorId >= 1) || !phrase) return false;

    try {
        const patch = eligibilityPatch({ choice: GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE });
        await updateGemTenderById({ id, ...patch });

        await createGemTenderComment({
            gem_tender_id: id,
            user_id: actorId,
            comment: `Phrase "${phrase}" was found in the tender document, so it was marked out of scope.`,
        });
        for (const activity of [
            `Changed eligibility from ${eligibilityLabel(null)} to ${eligibilityLabel(
                GEM_TENDER_ELIGIBILITY_CHOICES.OUT_OF_SCOPE,
            )}`,
            `Locked tender: ${patch.lock_message}`,
            `Added comment: "Phrase '${phrase}' was found in the tender document, so it was marked out of scope."`,
        ]) {
            await createGemTenderActivity({ gem_tender_id: id, user_id: actorId, activity });
        }
        return true;
    } catch (error) {
        logger.error(`markTenderOutOfScopeFromScan #${id}: ${error}`);
        return false;
    }
}
