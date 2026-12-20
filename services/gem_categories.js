import { AUTHORITIES } from "../constants.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import {
    createGemCategory,
    deleteGemCategoryById,
    getAllGemCategories,
    getGemCategoriesByGroupId,
    getGemCategoryByGroupIdAndName,
    getGemCategoryById,
    updateGemCategoryById,
} from "../db/gem_categories.js";
import {
    createGemCategoryGroup,
    deleteGemCategoryGroupById,
    getAllGemCategoryGroups,
    getGemCategoryGroupById,
    getGemCategoryGroupByName,
    updateGemCategoryGroupById,
} from "../db/gem_category_groups.js";
import { hasAuthority } from "../libs/app_page.js";
import { GEM_SCANNER_FEATURES, requireGemScannerAuthority } from "./gem_scanner_access.js";

export function canUseGemCategories(authorities, { super_admin = false } = {}) {
    if (super_admin) {
        return true;
    }
    return hasAuthority(authorities, AUTHORITIES.USE_PAGE_GEM_CATEGORIES);
}

/** Legacy GEM category-group APIs (UI removed); gate on Categories tab authority. */
async function requireGemCategoriesAuthority({ cookie, set, scan = false }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: scan
            ? [GEM_SCANNER_FEATURES.START_SCAN, GEM_SCANNER_FEATURES.CATEGORIES]
            : [GEM_SCANNER_FEATURES.CATEGORIES],
    });
}

function asName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

export async function getGemCategoryGroups({ cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }
    set.status = 200;
    return { groups: await getAllGemCategoryGroups() };
}

export async function addGemCategoryGroup({ body, cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Group name is required" };
    }

    let tenderCategoryId = null;
    if (body?.tender_category_id != null) {
        tenderCategoryId = Number(body.tender_category_id);
        if (!(tenderCategoryId >= 1)) {
            set.status = 400;
            return { error: "Invalid HammerByte category" };
        }
        const hbCategory = await getGemTenderCategoryById({ id: tenderCategoryId });
        if (!hbCategory) {
            set.status = 400;
            return { error: "HammerByte category not found" };
        }
    }

    const existingGroup = await getGemCategoryGroupByName({ name });
    if (existingGroup) {
        set.status = 409;
        return { error: "Group already exists" };
    }

    const id = await createGemCategoryGroup({
        name,
        tender_category_id: tenderCategoryId,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create group" };
    }

    const group = await getGemCategoryGroupById({ id });
    set.status = 201;
    return { message: "Group created", group };
}

export async function updateGemCategoryGroup({ params, body, cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingGroup = await getGemCategoryGroupById({ id: params.id });
    if (!existingGroup) {
        set.status = 404;
        return { error: "Group not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Group name is required" };
    }

    let tenderCategoryId = existingGroup.tender_category_id
        ? Number(existingGroup.tender_category_id)
        : null;
    if (body?.tender_category_id !== undefined) {
        if (body.tender_category_id == null) {
            tenderCategoryId = null;
        } else {
            tenderCategoryId = Number(body.tender_category_id);
            if (!(tenderCategoryId >= 1)) {
                set.status = 400;
                return { error: "Invalid HammerByte category" };
            }
            const hbCategory = await getGemTenderCategoryById({ id: tenderCategoryId });
            if (!hbCategory) {
                set.status = 400;
                return { error: "HammerByte category not found" };
            }
        }
    }

    const duplicate = await getGemCategoryGroupByName({ name });
    if (duplicate && Number(duplicate.id) !== Number(existingGroup.id)) {
        set.status = 409;
        return { error: "Group already exists" };
    }

    await updateGemCategoryGroupById({
        id: existingGroup.id,
        name,
        tender_category_id: tenderCategoryId,
    });
    const group = await getGemCategoryGroupById({ id: existingGroup.id });
    set.status = 200;
    return { message: "Group updated", group };
}

export async function deleteGemCategoryGroup({ params, cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingGroup = await getGemCategoryGroupById({ id: params.id });
    if (!existingGroup) {
        set.status = 404;
        return { error: "Group not found" };
    }

    await deleteGemCategoryGroupById({ id: existingGroup.id });
    set.status = 204;
}

export async function getGemCategories({ query, cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const groupId = Number(query?.group_id || 0);
    const categories =
        groupId >= 1
            ? await getGemCategoriesByGroupId({ group_id: groupId })
            : await getAllGemCategories();

    set.status = 200;
    return { categories };
}

export async function addGemCategory({ body, cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const group_id = Number(body?.group_id || 0);
    const name = asName(body?.name);
    if (!(group_id >= 1)) {
        set.status = 400;
        return { error: "Group is required" };
    }
    if (!name) {
        set.status = 400;
        return { error: "Category name is required" };
    }

    const group = await getGemCategoryGroupById({ id: group_id });
    if (!group) {
        set.status = 400;
        return { error: "Group not found" };
    }

    const existingCategory = await getGemCategoryByGroupIdAndName({ group_id, name });
    if (existingCategory) {
        set.status = 409;
        return { error: "Category already exists in this group" };
    }

    const id = await createGemCategory({ group_id, name });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create category" };
    }

    const category = await getGemCategoryById({ id });
    set.status = 201;
    return { message: "Category created", category };
}

export async function updateGemCategory({ params, body, cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingCategory = await getGemCategoryById({ id: params.id });
    if (!existingCategory) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const group_id = Number(body?.group_id || existingCategory.group_id || 0);
    const name = asName(body?.name);
    if (!(group_id >= 1)) {
        set.status = 400;
        return { error: "Group is required" };
    }
    if (!name) {
        set.status = 400;
        return { error: "Category name is required" };
    }

    const group = await getGemCategoryGroupById({ id: group_id });
    if (!group) {
        set.status = 400;
        return { error: "Group not found" };
    }

    const duplicate = await getGemCategoryByGroupIdAndName({ group_id, name });
    if (duplicate && Number(duplicate.id) !== Number(existingCategory.id)) {
        set.status = 409;
        return { error: "Category already exists in this group" };
    }

    await updateGemCategoryById({ id: existingCategory.id, group_id, name });
    const category = await getGemCategoryById({ id: existingCategory.id });
    set.status = 200;
    return { message: "Category updated", category };
}

export async function deleteGemCategory({ params, cookie, set }) {
    if (!(await requireGemCategoriesAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingCategory = await getGemCategoryById({ id: params.id });
    if (!existingCategory) {
        set.status = 404;
        return { error: "Category not found" };
    }

    await deleteGemCategoryById({ id: existingCategory.id });
    set.status = 204;
}

export async function startGemCategoryScan({ set }) {
    set.status = 410;
    return {
        error: "Advance Search category scans were removed; use Scanner date-range Scan",
        processing: false,
    };
}
