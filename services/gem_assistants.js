import {
    attachCategoriesToAssistants,
    createGemAssistant,
    deleteGemAssistantById,
    getAllGemAssistants,
    getGemAssistantById,
    getGemAssistantsByTenderCategoryId,
    replaceGemAssistantCategories,
    updateGemAssistantById,
} from "../db/gem_assistants.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import { AUTHORITIES } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import { getCurrentUser } from "./authentication.js";

export function canManageGemAssistants(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.MANAGE_GEM_ASSISTANTS);
}

async function requireManager({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!canManageGemAssistants(currentUser)) {
        set.status = 403;
        return {
            error: "Only a super admin or users with manage GEM assistants authority can do this",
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

export async function listGemAssistants({ cookie, set, query }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const tenderCategoryId = Number(query?.tender_category_id || 0);
    const base =
        tenderCategoryId >= 1
            ? await getGemAssistantsByTenderCategoryId({
                  tender_category_id: tenderCategoryId,
              })
            : await getAllGemAssistants();
    const assistants = await attachCategoriesToAssistants(base);
    set.status = 200;
    return { assistants };
}

export async function getGemAssistant({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const assistant = await getGemAssistantById({ id: params.id });
    if (!assistant) {
        set.status = 404;
        return { error: "Assistant not found" };
    }

    const [enriched] = await attachCategoriesToAssistants([assistant]);
    set.status = 200;
    return { assistant: enriched };
}

export async function addGemAssistant({ body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Assistant name is required" };
    }

    const categoryIds = asCategoryIds(body?.tender_category_ids ?? body?.category_ids);
    if (!categoryIds.length) {
        set.status = 400;
        return { error: "Select at least one category" };
    }

    const categoryCheck = await validateCategoryIds(categoryIds);
    if (categoryCheck.error) {
        set.status = 400;
        return { error: categoryCheck.error };
    }

    const id = await createGemAssistant({ name });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create assistant" };
    }

    await replaceGemAssistantCategories({
        assistant_id: id,
        tender_category_ids: categoryIds,
    });

    const [assistant] = await attachCategoriesToAssistants([
        await getGemAssistantById({ id }),
    ]);
    set.status = 201;
    return { message: "Assistant created", assistant };
}

export async function updateGemAssistant({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existing = await getGemAssistantById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Assistant not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Assistant name is required" };
    }

    const categoryIds = asCategoryIds(body?.tender_category_ids ?? body?.category_ids);
    if (!categoryIds.length) {
        set.status = 400;
        return { error: "Select at least one category" };
    }

    const categoryCheck = await validateCategoryIds(categoryIds);
    if (categoryCheck.error) {
        set.status = 400;
        return { error: categoryCheck.error };
    }

    await updateGemAssistantById({ id: existing.id, name });
    await replaceGemAssistantCategories({
        assistant_id: existing.id,
        tender_category_ids: categoryIds,
    });

    const [assistant] = await attachCategoriesToAssistants([
        await getGemAssistantById({ id: existing.id }),
    ]);
    set.status = 200;
    return { message: "Assistant updated", assistant };
}

export async function deleteGemAssistant({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existing = await getGemAssistantById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Assistant not found" };
    }

    await deleteGemAssistantById({ id: existing.id });
    set.status = 200;
    return { message: "Assistant deleted" };
}
