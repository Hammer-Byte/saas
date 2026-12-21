import {
    createGemInScopePhrase,
    deleteGemInScopePhraseById,
    getAllGemInScopePhrases,
    getGemInScopePhraseById,
    updateGemInScopePhraseById,
} from "../db/gem_in_scope_phrases.js";
import { SINGLE_WORD_PHRASE_ERROR, isSingleWordPhrase } from "../libs/phrase.js";
import { getPhraseCategoryLinks } from "../db/gem_tender_category_phrases.js";
import { GEM_SCANNER_FEATURES, requireGemScannerAuthority } from "./gem_scanner_access.js";

/** In scope phrases tab authority. */
async function requireScannerAuthority({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.IN_SCOPE_PHRASES],
    });
}

const authError = (set) => ({ error: set.status === 401 ? "Unauthorized" : "Missing authority" });

function asPhrase(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

async function findDuplicate(phrase, exceptId = null) {
    const lowered = phrase.toLowerCase();
    const all = (await getAllGemInScopePhrases()) ?? [];
    return all.find(
        (row) => row.phrase.toLowerCase() === lowered && Number(row.id) !== Number(exceptId),
    );
}

export async function getGemInScopePhrases({ cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) return authError(set);
    const phrases = (await getAllGemInScopePhrases()) ?? [];
    const links = await getPhraseCategoryLinks();
    const byPhrase = new Map();
    for (const link of links) {
        const phraseId = Number(link.phrase_id);
        if (!byPhrase.has(phraseId)) byPhrase.set(phraseId, []);
        byPhrase.get(phraseId).push({
            id: Number(link.tender_category_id),
            name: link.tender_category_name,
        });
    }
    set.status = 200;
    return {
        phrases: phrases.map((row) => ({
            ...row,
            categories: byPhrase.get(Number(row.id)) || [],
        })),
    };
}

export async function addGemInScopePhrase({ body, cookie, set }) {
    const currentUser = await requireScannerAuthority({ cookie, set });
    if (!currentUser) return authError(set);

    const phrase = asPhrase(body?.phrase);
    if (!phrase) {
        set.status = 400;
        return { error: "Phrase is required" };
    }
    if (isSingleWordPhrase(phrase)) {
        set.status = 400;
        return { error: SINGLE_WORD_PHRASE_ERROR };
    }
    if (await findDuplicate(phrase)) {
        set.status = 409;
        return { error: "This phrase already exists" };
    }

    const id = await createGemInScopePhrase({ phrase, created_by: currentUser.id });
    if (!id) {
        set.status = 409;
        return { error: "Failed to create phrase (duplicate?)" };
    }

    set.status = 201;
    return {
        message: "Phrase created",
        phrase: await getGemInScopePhraseById({ id }),
    };
}

export async function updateGemInScopePhrase({ params, body, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) return authError(set);

    const existingPhrase = await getGemInScopePhraseById({ id: params.id });
    if (!existingPhrase) {
        set.status = 404;
        return { error: "Phrase not found" };
    }

    const phrase = asPhrase(body?.phrase);
    if (!phrase) {
        set.status = 400;
        return { error: "Phrase is required" };
    }
    if (isSingleWordPhrase(phrase)) {
        set.status = 400;
        return { error: SINGLE_WORD_PHRASE_ERROR };
    }
    if (await findDuplicate(phrase, existingPhrase.id)) {
        set.status = 409;
        return { error: "This phrase already exists" };
    }

    const ok = await updateGemInScopePhraseById({ id: existingPhrase.id, phrase });
    if (!ok) {
        set.status = 409;
        return { error: "Failed to update phrase (duplicate?)" };
    }

    set.status = 200;
    return {
        message: "Phrase updated",
        phrase: await getGemInScopePhraseById({ id: existingPhrase.id }),
    };
}

export async function deleteGemInScopePhrase({ params, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) return authError(set);

    const existingPhrase = await getGemInScopePhraseById({ id: params.id });
    if (!existingPhrase) {
        set.status = 404;
        return { error: "Phrase not found" };
    }

    await deleteGemInScopePhraseById({ id: existingPhrase.id });
    set.status = 204;
}
