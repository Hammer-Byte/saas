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

/** The set of words in a tender text (already normalised), for the word lookups below. */
function wordSetOf(text) {
    const haystack = normalizePhraseText(text);
    return haystack ? new Set(haystack.split(" ")) : null;
}

/**
 * A phrase matches when EVERY one of its words appears somewhere in the text (whole words, any order,
 * not necessarily next to each other): "intel i5" matches a bid that has "intel" in one place and "i5"
 * in another. Commas and spaces both just separate the words.
 */
function phraseMatches(wordSet, item) {
    return item.words.every((word) => wordSet.has(word));
}

/**
 * Prepare saved phrases once per scan: [{ phrase, needle, words }].
 * Accepts DB rows or plain strings; blank entries are dropped.
 */
export function prepareInScopePhrases(phrases = []) {
    const prepared = [];
    for (const item of phrases || []) {
        const phrase = String((item && typeof item === "object" ? item.phrase : item) || "")
            .trim()
            .replace(/\s+/g, " ");
        const needle = normalizePhraseText(phrase);
        if (needle) prepared.push({ phrase, needle, words: [...new Set(needle.split(" "))] });
    }
    return prepared;
}

/**
 * Whether tender quantity is inside a category's configured range.
 * Missing / non-positive quantity fails when quantity_applicable is on.
 */
export function categoryPassesQuantityGate(category, quantity) {
    if (!category?.quantity_applicable) return true;
    const q = Number(quantity);
    if (!Number.isFinite(q) || q <= 0) return false;
    const min = Number(category.quantity_min);
    const max = Number(category.quantity_max);
    if (!Number.isFinite(min) || !Number.isFinite(max)) return false;
    return q >= min && q <= max;
}

export const MIN_CATEGORY_MATCH_PERCENT_DEFAULT = 25;

/**
 * Rank categories by keyword coverage: percent = distinct category keywords found as whole words in
 * the tender text / total keywords of that category. Highest percent wins; ties: more matched
 * keywords, then the lower category id. Categories under minPercent, without keywords, or failing the
 * quantity gate are dropped.
 *
 * @returns {{ categoryId: number, matchedKeywords: string[], hitCount: number, keywordCount: number,
 *   percent: number, kind: string|null }[]}
 */
export function pickTopCategoriesByKeywords({
    pdfText,
    categories = [],
    quantity = null,
    minPercent = MIN_CATEGORY_MATCH_PERCENT_DEFAULT,
    limit = 10,
}) {
    const wordSet = wordSetOf(pdfText);
    if (!wordSet) return [];
    const cap = Number(limit) >= 1 ? Math.round(Number(limit)) : 10;
    const threshold = Number.isFinite(Number(minPercent)) ? Number(minPercent) : MIN_CATEGORY_MATCH_PERCENT_DEFAULT;
    const ranked = [];

    for (const category of categories || []) {
        const categoryId = Number(category.id);
        if (!(categoryId >= 1)) continue;
        if (!categoryPassesQuantityGate(category, quantity)) continue;

        const keywords = [
            ...new Set(
                (category.keywords || [])
                    .map((keyword) => normalizePhraseText(keyword))
                    .filter(Boolean),
            ),
        ];
        if (!keywords.length) continue;

        const matchedKeywords = keywords.filter((keyword) => wordSet.has(keyword));
        const percent = (matchedKeywords.length / keywords.length) * 100;
        if (!matchedKeywords.length || percent < threshold) continue;

        ranked.push({
            categoryId,
            matchedKeywords,
            hitCount: matchedKeywords.length,
            keywordCount: keywords.length,
            percent: Math.round(percent * 10) / 10,
            kind: category.kind || null,
        });
    }

    ranked.sort((left, right) => {
        if (right.percent !== left.percent) return right.percent - left.percent;
        if (right.hitCount !== left.hitCount) return right.hitCount - left.hitCount;
        return left.categoryId - right.categoryId;
    });

    return ranked.slice(0, cap);
}

/**
 * Score vendors by whole-word product-phrase hits against combined bid+SOW text.
 * Winner = highest hit count; ties → larger sum of matched phrase lengths; then lowest id.
 *
 * @returns {{ vendorId: number, matchedPhrases: string[], hitCount: number } | null}
 */
export function pickWinningVendorByPhrases({ pdfText, vendors = [] }) {
    const wordSet = wordSetOf(pdfText);
    if (!wordSet) return null;

    let best = null;
    for (const vendor of vendors || []) {
        const vendorId = Number(vendor.id);
        if (!(vendorId >= 1)) continue;

        const prepared = prepareInScopePhrases(vendor.phrases || []);
        if (!prepared.length) continue;

        const matched = prepared.filter((item) => phraseMatches(wordSet, item));
        if (!matched.length) continue;

        const hitCount = matched.length;
        const lengthScore = matched.reduce((sum, item) => sum + item.needle.length, 0);
        const candidate = {
            vendorId,
            matchedPhrases: matched.map((item) => item.phrase),
            hitCount,
            lengthScore,
        };

        if (
            !best ||
            candidate.hitCount > best.hitCount ||
            (candidate.hitCount === best.hitCount &&
                candidate.lengthScore > best.lengthScore) ||
            (candidate.hitCount === best.hitCount &&
                candidate.lengthScore === best.lengthScore &&
                candidate.vendorId < best.vendorId)
        ) {
            best = candidate;
        }
    }

    if (!best) return null;
    return {
        vendorId: best.vendorId,
        matchedPhrases: best.matchedPhrases,
        hitCount: best.hitCount,
    };
}

/**
 * Resolve which vendor to tag for a winning category.
 * - 0 vendors → none
 * - 1 vendor → that vendor (no phrase compare)
 * - 2+ → highest product-phrase score; none if no phrases match
 */
export function resolveVendorForCategory({
    pdfText,
    vendors = [],
}) {
    const list = Array.isArray(vendors) ? vendors.filter((v) => Number(v?.id) >= 1) : [];
    if (!list.length) {
        return { vendorId: null, matchedPhrases: [] };
    }
    if (list.length === 1) {
        return { vendorId: Number(list[0].id), matchedPhrases: [] };
    }
    const win = pickWinningVendorByPhrases({ pdfText, vendors: list });
    if (!win) {
        return { vendorId: null, matchedPhrases: [] };
    }
    return { vendorId: win.vendorId, matchedPhrases: win.matchedPhrases };
}

export const NO_IN_SCOPE_PHRASE_REASON = "No category matched enough of its keywords in the tender document";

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
