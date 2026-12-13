import {
    createGemTenderCategory,
    deleteGemTenderCategoryById,
    getAllGemTenderCategories,
    getGemTenderCategoryById,
    getGemTenderCategoryByName,
    updateGemTenderCategoryById,
} from "../db/gem_tender_categories.js";
import { attachVendorsToCategories } from "../db/gem_vendors.js";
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

/** Listing is also needed by the Direct Search and Advance Search tabs (category dropdowns). */
async function requireCategoryListAuthority({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        any: [
            GEM_SCANNER_FEATURES.CATEGORIES,
            GEM_SCANNER_FEATURES.DIRECT_SEARCH,
            GEM_SCANNER_FEATURES.ADVANCE_SEARCH,
        ],
    });
}

function asName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

export async function listGemTenderCategories({ cookie, set }) {
    const currentUser = await requireCategoryListAuthority({ cookie, set });
    if (!currentUser) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }
    let categories = await getAllGemTenderCategories();
    const user = {
        authorities: currentUser.authorities,
        super_admin: !!currentUser.super_admin,
    };
    if (hasGemScannerAccess(user, GEM_SCANNER_FEATURES.CATEGORIES)) {
        categories = await attachVendorsToCategories(categories);
    }
    set.status = 200;
    return { categories };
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

    const existing = await getGemTenderCategoryByName({ name });
    if (existing) {
        set.status = 409;
        return { error: "Category already exists" };
    }

    const id = await createGemTenderCategory({ name });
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

    const existing = await getGemTenderCategoryById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Category name is required" };
    }

    const duplicate = await getGemTenderCategoryByName({ name });
    if (duplicate && Number(duplicate.id) !== Number(existing.id)) {
        set.status = 409;
        return { error: "Category already exists" };
    }

    await updateGemTenderCategoryById({ id: existing.id, name });
    set.status = 200;
    return {
        message: "Category updated",
        category: await getGemTenderCategoryById({ id: existing.id }),
    };
}

export async function deleteGemTenderCategory({ params, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existing = await getGemTenderCategoryById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Category not found" };
    }

    await deleteGemTenderCategoryById({ id: existing.id });
    set.status = 204;
}
