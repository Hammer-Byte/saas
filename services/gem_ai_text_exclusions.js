import {
    createGemAiTextExclusion,
    deleteGemAiTextExclusionById,
    getAllGemAiTextExclusions,
    getGemAiTextExclusionById,
    getGemAiTextExclusionByName,
    updateGemAiTextExclusionById,
} from "../db/gem_ai_text_exclusions.js";
import {
    DEFAULT_GEM_AI_TEXT_EXCLUSIONS,
    validateGemAiTextExclusion,
} from "../libs/gem_ai_text_exclusions.js";
import {
    GEM_SCANNER_FEATURES,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

function toPublicExclusion(row) {
    return { id: Number(row.id), name: row.name, pattern: row.pattern, flags: row.flags, active: !!Number(row.active) };
}

async function requireAiAuthority({ cookie, set }) {
    return await requireGemScannerAuthority({ cookie, set, all: [GEM_SCANNER_FEATURES.AI_MODEL] });
}

export async function getGemAiTextExclusions({ cookie, set }) {
    if (!(await requireAiAuthority({ cookie, set }))) return scannerAuthError(set);
    set.status = 200;
    return { exclusions: (await getAllGemAiTextExclusions()).map(toPublicExclusion) };
}

function checkBody(body, set) {
    const error = validateGemAiTextExclusion({ pattern: body.pattern, flags: body.flags });
    if (error) {
        set.status = 400;
        return { error };
    }
    return null;
}

export async function addGemAiTextExclusion({ body, cookie, set }) {
    const currentUser = await requireAiAuthority({ cookie, set });
    if (!currentUser) return scannerAuthError(set);
    const invalid = checkBody(body, set);
    if (invalid) return invalid;
    const name = body.name.trim();
    if (!name) {
        set.status = 400;
        return { error: "Name is required" };
    }
    if (await getGemAiTextExclusionByName({ name })) {
        set.status = 409;
        return { error: "A rule with this name already exists" };
    }
    const id = await createGemAiTextExclusion({
        name,
        pattern: body.pattern,
        flags: body.flags,
        active: body.active,
        updated_by: currentUser.id,
    });
    if (!id) {
        set.status = 500;
        return { error: "Failed to add the rule" };
    }
    set.status = 201;
    return { message: "Rule added", exclusion: toPublicExclusion(await getGemAiTextExclusionById({ id })) };
}

export async function updateGemAiTextExclusion({ params, body, cookie, set }) {
    const currentUser = await requireAiAuthority({ cookie, set });
    if (!currentUser) return scannerAuthError(set);
    const existingExclusion = await getGemAiTextExclusionById({ id: params.id });
    if (!existingExclusion) {
        set.status = 404;
        return { error: "Rule not found" };
    }
    const invalid = checkBody(body, set);
    if (invalid) return invalid;
    const name = body.name.trim();
    if (!name) {
        set.status = 400;
        return { error: "Name is required" };
    }
    const sameName = await getGemAiTextExclusionByName({ name });
    if (sameName && Number(sameName.id) !== Number(existingExclusion.id)) {
        set.status = 409;
        return { error: "A rule with this name already exists" };
    }
    await updateGemAiTextExclusionById({
        id: existingExclusion.id,
        name,
        pattern: body.pattern,
        flags: body.flags,
        active: body.active,
        updated_by: currentUser.id,
    });
    set.status = 200;
    return {
        message: "Rule saved",
        exclusion: toPublicExclusion(await getGemAiTextExclusionById({ id: existingExclusion.id })),
    };
}

export async function deleteGemAiTextExclusion({ params, cookie, set }) {
    if (!(await requireAiAuthority({ cookie, set }))) return scannerAuthError(set);
    const existingExclusion = await getGemAiTextExclusionById({ id: params.id });
    if (!existingExclusion) {
        set.status = 404;
        return { error: "Rule not found" };
    }
    await deleteGemAiTextExclusionById({ id: existingExclusion.id });
    set.status = 200;
    return { message: "Rule deleted" };
}

/** Adds the standard GeM boilerplate rules that are not there yet (matched by name); existing rules are left alone. */
export async function addDefaultGemAiTextExclusions({ cookie, set }) {
    const currentUser = await requireAiAuthority({ cookie, set });
    if (!currentUser) return scannerAuthError(set);
    let added = 0;
    for (const rule of DEFAULT_GEM_AI_TEXT_EXCLUSIONS) {
        if (await getGemAiTextExclusionByName({ name: rule.name })) continue;
        const id = await createGemAiTextExclusion({ ...rule, active: true, updated_by: currentUser.id });
        if (id) added += 1;
    }
    set.status = 200;
    return {
        message: added ? `Added ${added} standard rule(s)` : "All standard rules are already there",
        exclusions: (await getAllGemAiTextExclusions()).map(toPublicExclusion),
    };
}
