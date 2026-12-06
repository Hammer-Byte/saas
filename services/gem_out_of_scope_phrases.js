import {
    createGemOutOfScopePhrase,
    deleteGemOutOfScopePhraseById,
    getAllGemOutOfScopePhrases,
    getGemOutOfScopePhraseById,
    updateGemOutOfScopePhraseById,
} from "../db/gem_out_of_scope_phrases.js";
import { canUseGemCategories } from "./gem_categories.js";
import { getCurrentUser } from "./authentication.js";

async function requireScannerAuthority({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return null;
    }
    if (
        !canUseGemCategories(currentUser.authorities, {
            super_admin: currentUser.super_admin,
        })
    ) {
        set.status = 403;
        return null;
    }
    return currentUser;
}

const authError = (set) => ({ error: set.status === 401 ? "Unauthorized" : "Missing authority" });

function asPhrase(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

async function findDuplicate(phrase, exceptId = null) {
    const lowered = phrase.toLowerCase();
    const all = await getAllGemOutOfScopePhrases();
    return all.find(
        (row) => row.phrase.toLowerCase() === lowered && Number(row.id) !== Number(exceptId),
    );
}

export async function listGemOutOfScopePhrases({ cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) return authError(set);
    set.status = 200;
    return { phrases: await getAllGemOutOfScopePhrases() };
}

export async function addGemOutOfScopePhrase({ body, cookie, set }) {
    const currentUser = await requireScannerAuthority({ cookie, set });
    if (!currentUser) return authError(set);

    const phrase = asPhrase(body?.phrase);
    if (!phrase) {
        set.status = 400;
        return { error: "Phrase is required" };
    }
    if (await findDuplicate(phrase)) {
        set.status = 409;
        return { error: "This phrase already exists" };
    }

    const id = await createGemOutOfScopePhrase({ phrase, created_by: currentUser.id });
    if (!id) {
        set.status = 409;
        return { error: "Failed to create phrase (duplicate?)" };
    }

    set.status = 201;
    return {
        message: "Phrase created",
        phrase: await getGemOutOfScopePhraseById({ id }),
    };
}

export async function updateGemOutOfScopePhrase({ params, body, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) return authError(set);

    const existing = await getGemOutOfScopePhraseById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Phrase not found" };
    }

    const phrase = asPhrase(body?.phrase);
    if (!phrase) {
        set.status = 400;
        return { error: "Phrase is required" };
    }
    if (await findDuplicate(phrase, existing.id)) {
        set.status = 409;
        return { error: "This phrase already exists" };
    }

    const ok = await updateGemOutOfScopePhraseById({ id: existing.id, phrase });
    if (!ok) {
        set.status = 409;
        return { error: "Failed to update phrase (duplicate?)" };
    }

    set.status = 200;
    return {
        message: "Phrase updated",
        phrase: await getGemOutOfScopePhraseById({ id: existing.id }),
    };
}

export async function deleteGemOutOfScopePhrase({ params, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) return authError(set);

    const existing = await getGemOutOfScopePhraseById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Phrase not found" };
    }

    await deleteGemOutOfScopePhraseById({ id: existing.id });
    set.status = 204;
}
