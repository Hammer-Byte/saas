import { SINGLE_WORD_PHRASE_ERROR, isSingleWordPhrase } from "../libs/phrase.js";
import {
    GEM_TENDER_CATEGORY_KINDS,
    GEM_TENDER_CATEGORY_KIND_LABELS,
} from "../constants.js";
import {
    createGemTenderCategory,
    deleteGemTenderCategoryById,
    getAllGemTenderCategories,
    getGemTenderCategoryById,
    getGemTenderCategoryByName,
    updateGemTenderCategoryById,
} from "../db/gem_tender_categories.js";
import {
    getPhrasesForTenderCategory,
    linkPhraseToTenderCategory,
    setPhrasesForTenderCategory,
    unlinkPhraseFromTenderCategory,
} from "../db/gem_tender_category_phrases.js";
import {
    createGemInScopePhrase,
    getAllGemInScopePhrases,
    getGemInScopePhraseById,
} from "../db/gem_in_scope_phrases.js";
import { attachVendorsToCategories, getAllGemVendors } from "../db/gem_vendors.js";
import {
    GEM_SCANNER_FEATURES,
    hasGemScannerAccess,
    requireGemScannerAuthority,
} from "./gem_scanner_access.js";

/** Changing categories needs the Categories tab authority. */
async function requireScannerAuthority({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.CATEGORIES],
    });
}

async function requireCategoryListAuthority({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        any: [GEM_SCANNER_FEATURES.CATEGORIES],
    });
}

function asName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

function asPhrase(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

function normalizeKind(kind) {
    const value = String(kind || "").trim().toLowerCase();
    return value === GEM_TENDER_CATEGORY_KINDS.SERVICE
        ? GEM_TENDER_CATEGORY_KINDS.SERVICE
        : GEM_TENDER_CATEGORY_KINDS.PRODUCT;
}

function parseQuantityFields(body) {
    const quantity_applicable = !!body?.quantity_applicable;
    if (!quantity_applicable) {
        return { quantity_applicable: false, quantity_min: null, quantity_max: null };
    }
    const minRaw = body?.quantity_min;
    const maxRaw = body?.quantity_max;
    const quantity_min = minRaw === "" || minRaw == null ? NaN : Number(minRaw);
    const quantity_max = maxRaw === "" || maxRaw == null ? NaN : Number(maxRaw);
    if (!Number.isFinite(quantity_min) || quantity_min < 0 || !Number.isInteger(quantity_min)) {
        return { error: "Quantity min must be a whole number ≥ 0" };
    }
    if (!Number.isFinite(quantity_max) || quantity_max < 0 || !Number.isInteger(quantity_max)) {
        return { error: "Quantity max must be a whole number ≥ 0" };
    }
    if (quantity_max < quantity_min) {
        return { error: "Quantity max must be ≥ min" };
    }
    return { quantity_applicable: true, quantity_min, quantity_max };
}

export async function getGemTenderCategories({ cookie, set, query }) {
    const currentUser = await requireCategoryListAuthority({ cookie, set });
    if (!currentUser) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }
    const activeOnly = String(query?.active_only || "") === "1" || query?.active_only === true;
    let categories = await getAllGemTenderCategories({ active_only: activeOnly });
    const user = {
        authorities: currentUser.authorities,
        super_admin: !!currentUser.super_admin,
    };
    if (hasGemScannerAccess(user, GEM_SCANNER_FEATURES.CATEGORIES)) {
        categories = await attachVendorsToCategories(categories);
    }
    set.status = 200;
    return {
        categories,
        kindLabels: GEM_TENDER_CATEGORY_KIND_LABELS,
    };
}

export async function getGemTenderCategoryDetail({ params, cookie, set }) {
    const currentUser = await requireScannerAuthority({ cookie, set });
    if (!currentUser) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }
    const category = await getGemTenderCategoryById({ id: params.id });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }
    const [withVendors] = await attachVendorsToCategories([category]);
    const phrases = await getPhrasesForTenderCategory({ tender_category_id: category.id });
    const allPhrases = (await getAllGemInScopePhrases()) ?? [];
    const vendors = await getAllGemVendors();
    set.status = 200;
    return {
        category: withVendors || category,
        phrases,
        allPhrases,
        vendors,
        kindLabels: GEM_TENDER_CATEGORY_KIND_LABELS,
    };
}

export async function addGemTenderCategory({ body, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Category name is required" };
    }

    const existingCategory = await getGemTenderCategoryByName({ name });
    if (existingCategory) {
        set.status = 409;
        return { error: "Category already exists" };
    }

    const quantity = parseQuantityFields(body || {});
    if (quantity.error) {
        set.status = 400;
        return { error: quantity.error };
    }

    const id = await createGemTenderCategory({
        name,
        kind: normalizeKind(body?.kind),
        active: body?.active === undefined ? true : !!body.active,
        quantity_applicable: quantity.quantity_applicable,
        quantity_min: quantity.quantity_min,
        quantity_max: quantity.quantity_max,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create category" };
    }

    set.status = 201;
    return {
        message: "Category created",
        category: await getGemTenderCategoryById({ id }),
    };
}

export async function updateGemTenderCategory({ params, body, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingCategory = await getGemTenderCategoryById({ id: params.id });
    if (!existingCategory) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const name = asName(body?.name ?? existingCategory.name);
    if (!name) {
        set.status = 400;
        return { error: "Category name is required" };
    }

    const duplicate = await getGemTenderCategoryByName({ name });
    if (duplicate && Number(duplicate.id) !== Number(existingCategory.id)) {
        set.status = 409;
        return { error: "Category already exists" };
    }

    const quantity = parseQuantityFields({
        quantity_applicable:
            body?.quantity_applicable === undefined
                ? existingCategory.quantity_applicable
                : body.quantity_applicable,
        quantity_min: body?.quantity_min === undefined ? existingCategory.quantity_min : body.quantity_min,
        quantity_max: body?.quantity_max === undefined ? existingCategory.quantity_max : body.quantity_max,
    });
    if (quantity.error) {
        set.status = 400;
        return { error: quantity.error };
    }

    await updateGemTenderCategoryById({
        id: existingCategory.id,
        name,
        kind: body?.kind === undefined ? existingCategory.kind : normalizeKind(body.kind),
        active: body?.active === undefined ? !!Number(existingCategory.active) : !!body.active,
        quantity_applicable: quantity.quantity_applicable,
        quantity_min: quantity.quantity_min,
        quantity_max: quantity.quantity_max,
    });

    if (Array.isArray(body?.phrase_ids)) {
        const ok = await setPhrasesForTenderCategory({
            tender_category_id: existingCategory.id,
            phrase_ids: body.phrase_ids,
        });
        if (!ok) {
            set.status = 400;
            return { error: "Failed to update category phrases" };
        }
    }

    set.status = 200;
    return {
        message: "Category updated",
        category: await getGemTenderCategoryById({ id: existingCategory.id }),
        phrases: await getPhrasesForTenderCategory({ tender_category_id: existingCategory.id }),
    };
}

export async function deleteGemTenderCategory({ params, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingCategory = await getGemTenderCategoryById({ id: params.id });
    if (!existingCategory) {
        set.status = 404;
        return { error: "Category not found" };
    }

    await deleteGemTenderCategoryById({ id: existingCategory.id });
    set.status = 204;
}

export async function linkCategoryPhrase({ params, body, cookie, set }) {
    const currentUser = await requireScannerAuthority({ cookie, set });
    if (!currentUser) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const category = await getGemTenderCategoryById({ id: params.id });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }

    let phraseId = Number(body?.phrase_id || 0);
    const phraseText = asPhrase(body?.phrase);
    if (!(phraseId >= 1) && phraseText) {
        const all = (await getAllGemInScopePhrases()) ?? [];
        const existingPhrase = all.find(
            (row) => String(row.phrase).toLowerCase() === phraseText.toLowerCase(),
        );
        if (existingPhrase) {
            phraseId = Number(existingPhrase.id);
        } else {
            if (isSingleWordPhrase(phraseText)) {
                set.status = 400;
                return { error: SINGLE_WORD_PHRASE_ERROR };
            }
            phraseId = await createGemInScopePhrase({
                phrase: phraseText,
                created_by: currentUser.id,
            });
            if (!phraseId) {
                set.status = 409;
                return { error: "Failed to create phrase" };
            }
        }
    }

    if (!(phraseId >= 1)) {
        set.status = 400;
        return { error: "phrase_id or phrase is required" };
    }

    const phrase = await getGemInScopePhraseById({ id: phraseId });
    if (!phrase) {
        set.status = 404;
        return { error: "Phrase not found" };
    }

    const ok = await linkPhraseToTenderCategory({
        tender_category_id: category.id,
        phrase_id: phraseId,
    });
    if (!ok) {
        set.status = 400;
        return { error: "Failed to link phrase" };
    }

    set.status = 200;
    return {
        message: "Phrase linked",
        phrases: await getPhrasesForTenderCategory({ tender_category_id: category.id }),
    };
}

export async function unlinkCategoryPhrase({ params, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const category = await getGemTenderCategoryById({ id: params.id });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const phraseId = Number(params.phraseId);
    if (!(phraseId >= 1)) {
        set.status = 400;
        return { error: "Invalid phrase id" };
    }

    await unlinkPhraseFromTenderCategory({
        tender_category_id: category.id,
        phrase_id: phraseId,
    });

    set.status = 200;
    return {
        message: "Phrase unlinked",
        phrases: await getPhrasesForTenderCategory({ tender_category_id: category.id }),
    };
}
