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
    createGemTenderCategorySearchKeywords,
    deleteGemTenderCategorySearchKeywordByName,
    getAllGemTenderCategorySearchKeywordOwnersByKeyword,
    getAllGemTenderCategorySearchKeywordsByCategoryId,
} from "../db/gem_tender_category_search_keywords.js";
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

/** Splits typed search keywords on commas / new lines; multi-word phrases are kept, spaces collapsed, deduplicated. */
function parseSearchKeywords(value) {
    const phrases = String(value || "")
        .split(/[,\n;]+/)
        .map((phrase) => phrase.trim().replace(/\s+/g, " "))
        .filter(Boolean);
    const seen = new Set();
    const result = [];
    for (const phrase of phrases) {
        const key = phrase.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(phrase);
    }
    return result;
}

function normalizeKind(kind) {
    const value = String(kind || "").trim().toLowerCase();
    return value === GEM_TENDER_CATEGORY_KINDS.SERVICE
        ? GEM_TENDER_CATEGORY_KINDS.SERVICE
        : GEM_TENDER_CATEGORY_KINDS.PRODUCT;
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
    const searchKeywords = await getAllGemTenderCategorySearchKeywordsByCategoryId({
        tender_category_id: category.id,
    });
    const vendors = await getAllGemVendors();
    set.status = 200;
    return {
        category: withVendors || category,
        searchKeywords,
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

    const id = await createGemTenderCategory({
        name,
        kind: normalizeKind(body?.kind),
        active: body?.active === undefined ? true : !!body.active,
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

    await updateGemTenderCategoryById({
        id: existingCategory.id,
        name,
        kind: body?.kind === undefined ? existingCategory.kind : normalizeKind(body.kind),
        active: body?.active === undefined ? !!Number(existingCategory.active) : !!body.active,
    });

    set.status = 200;
    return {
        message: "Category updated",
        category: await getGemTenderCategoryById({ id: existingCategory.id }),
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

export async function addGemTenderCategorySearchKeywords({ params, body, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }
    const category = await getGemTenderCategoryById({ id: params.id });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }
    const keywords = parseSearchKeywords(body.keywords);
    if (!keywords.length) {
        set.status = 400;
        return { error: "Enter at least one search keyword" };
    }
    if (keywords.some((keyword) => keyword.length > 255)) {
        set.status = 400;
        return { error: "A search keyword can be at most 255 characters" };
    }
    // A search keyword belongs to one category only (the scan searches it once and files it under its category).
    const taken = [];
    for (const keyword of keywords) {
        const otherOwners = (await getAllGemTenderCategorySearchKeywordOwnersByKeyword({ keyword })).filter(
            (owner) => Number(owner.category_id) !== Number(category.id),
        );
        if (otherOwners.length) taken.push(`“${keyword}” (already in ${otherOwners.map((owner) => owner.category_name).join(", ")})`);
    }
    if (taken.length) {
        set.status = 409;
        return {
            error: `A keyword can belong to one category only. Nothing was added; already used: ${taken.join("; ")}`,
        };
    }
    const ok = await createGemTenderCategorySearchKeywords({
        tender_category_id: category.id,
        keywords,
    });
    if (!ok) {
        set.status = 400;
        return { error: "Failed to add search keywords" };
    }
    set.status = 200;
    return {
        message: "Search keywords added",
        searchKeywords: await getAllGemTenderCategorySearchKeywordsByCategoryId({
            tender_category_id: category.id,
        }),
    };
}

export async function deleteGemTenderCategorySearchKeyword({ params, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }
    const category = await getGemTenderCategoryById({ id: params.id });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }
    await deleteGemTenderCategorySearchKeywordByName({
        tender_category_id: category.id,
        keyword: String(params.keyword || ""),
    });
    set.status = 200;
    return {
        message: "Search keyword removed",
        searchKeywords: await getAllGemTenderCategorySearchKeywordsByCategoryId({
            tender_category_id: category.id,
        }),
    };
}
