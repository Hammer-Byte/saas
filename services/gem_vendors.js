import {
    attachVendorsToCategories,
    attachCategoriesToVendors,
    createGemVendor,
    deleteGemVendorById,
    getAllGemVendors,
    getGemVendorById,
    getGemVendorsByTenderCategoryId,
    replaceGemVendorCategories,
    replaceGemCategoryVendors,
    updateGemVendorById,
} from "../db/gem_vendors.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import { AUTHORITIES } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import { getCurrentUser } from "./authentication.js";

export function canManageGemVendors(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.MANAGE_GEM_VENDORS);
}

/** Assign vendors on an eligible tender detail (separate from catalog management). */
export function canAssignGemTenderVendors(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.ASSIGN_GEM_TENDER_VENDOR);
}

async function requireManager({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!canManageGemVendors(currentUser)) {
        set.status = 403;
        return {
            error: "Only a super admin or users with manage GEM vendors authority can do this",
            currentUser,
        };
    }
    return { currentUser };
}

function asName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 255);
}

function asCategoryIds(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return [...new Set(value.map(Number).filter((id) => id >= 1))];
}

async function validateCategoryIds(categoryIds) {
    for (const id of categoryIds) {
        const category = await getGemTenderCategoryById({ id });
        if (!category) {
            return { error: `Category not found: ${id}` };
        }
    }
    return { ok: true };
}

export async function listGemVendors({ cookie, set, query }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const tenderCategoryId = Number(query?.tender_category_id || 0);
    const base =
        tenderCategoryId >= 1
            ? await getGemVendorsByTenderCategoryId({
                  tender_category_id: tenderCategoryId,
              })
            : await getAllGemVendors();
    const vendors = await attachCategoriesToVendors(base);
    set.status = 200;
    return { vendors };
}

export async function getGemVendor({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const vendor = await getGemVendorById({ id: params.id });
    if (!vendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    const [enriched] = await attachCategoriesToVendors([vendor]);
    set.status = 200;
    return { vendor: enriched };
}

export async function addGemVendor({ body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Vendor name is required" };
    }

    const categoryIds = asCategoryIds(body?.tender_category_ids ?? body?.category_ids);
    if (categoryIds.length) {
        const categoryCheck = await validateCategoryIds(categoryIds);
        if (categoryCheck.error) {
            set.status = 400;
            return { error: categoryCheck.error };
        }
    }

    const id = await createGemVendor({ name });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create vendor" };
    }

    if (categoryIds.length) {
        await replaceGemVendorCategories({
            vendor_id: id,
            tender_category_ids: categoryIds,
        });
    }

    const [vendor] = await attachCategoriesToVendors([
        await getGemVendorById({ id }),
    ]);
    set.status = 201;
    return { message: "Vendor created", vendor };
}

export async function updateGemVendor({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existing = await getGemVendorById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Vendor name is required" };
    }

    const hasCategoryField =
        body?.tender_category_ids !== undefined || body?.category_ids !== undefined;
    const categoryIds = asCategoryIds(body?.tender_category_ids ?? body?.category_ids);
    if (hasCategoryField && categoryIds.length) {
        const categoryCheck = await validateCategoryIds(categoryIds);
        if (categoryCheck.error) {
            set.status = 400;
            return { error: categoryCheck.error };
        }
    }

    await updateGemVendorById({ id: existing.id, name });
    if (hasCategoryField) {
        await replaceGemVendorCategories({
            vendor_id: existing.id,
            tender_category_ids: categoryIds,
        });
    }

    const [vendor] = await attachCategoriesToVendors([
        await getGemVendorById({ id: existing.id }),
    ]);
    set.status = 200;
    return { message: "Vendor updated", vendor };
}

export async function deleteGemVendor({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existing = await getGemVendorById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    await deleteGemVendorById({ id: existing.id });
    set.status = 200;
    return { message: "Vendor deleted" };
}

export async function setCategoryVendors({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const tenderCategoryId = Number(params.tenderCategoryId || params.id || 0);
    if (!(tenderCategoryId >= 1)) {
        set.status = 400;
        return { error: "Invalid category" };
    }

    const category = await getGemTenderCategoryById({ id: tenderCategoryId });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const vendorIds = Array.isArray(body?.vendor_ids)
        ? [...new Set(body.vendor_ids.map(Number).filter((id) => id >= 1))]
        : [];

    for (const vendorId of vendorIds) {
        const vendor = await getGemVendorById({ id: vendorId });
        if (!vendor) {
            set.status = 400;
            return { error: `Vendor not found: ${vendorId}` };
        }
    }

    await replaceGemCategoryVendors({
        tender_category_id: tenderCategoryId,
        vendor_ids: vendorIds,
    });

    const [enriched] = await attachVendorsToCategories([category]);
    set.status = 200;
    return { message: "Category vendors updated", category: enriched };
}
