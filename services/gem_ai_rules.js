import {
    createGemAiRule,
    deleteGemAiRuleById,
    getAllGemAiRules,
    getGemAiRuleById,
    updateGemAiRuleById,
} from "../db/gem_ai_rules.js";
import { executeSQLQuery } from "../libs/db.js";
import { canManageGemAssistants } from "./gem_assistants.js";
import { getCurrentUser } from "./authentication.js";

const MAX_BODY_CHARS = 100000;
const MAX_TITLE_CHARS = 255;
/** Reserved public aliases: /api/scope → 1, /api/rules → 2. */
export const GEM_AI_RULE_SCOPE_ID = 1;
export const GEM_AI_RULE_ELIGIBILITY_ID = 2;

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

function asTitle(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, MAX_TITLE_CHARS);
}

function asBody(value) {
    return String(value ?? "");
}

async function ensurePublicRule({ id, title }) {
    let rule = await getGemAiRuleById({ id });
    if (rule) return rule;
    await executeSQLQuery(
        (sql) => sql`
            INSERT IGNORE INTO GEM_AI_RULES (id, title, body)
            VALUES (${id}, ${title}, ${""})
        `,
    ).catch(() => {});
    return await getGemAiRuleById({ id });
}

/** Public plain-text body for a rule id. */
export async function getPublicAiRuleText({ params, set }) {
    const id = Number(params?.id || 0);
    if (!(id >= 1)) {
        set.status = 404;
        return "Not found";
    }
    const rule = await getGemAiRuleById({ id });
    if (!rule) {
        set.status = 404;
        set.headers["content-type"] = "text/plain; charset=utf-8";
        return "Not found";
    }
    set.headers["content-type"] = "text/plain; charset=utf-8";
    set.status = 200;
    return String(rule.body ?? "");
}

/** Alias: /api/scope → AI rule 1. */
export async function getPublicScopeText({ set }) {
    await ensurePublicRule({ id: GEM_AI_RULE_SCOPE_ID, title: "Scope" });
    return await getPublicAiRuleText({ params: { id: GEM_AI_RULE_SCOPE_ID }, set });
}

/** Alias: /api/rules → AI rule 2. */
export async function getPublicRulesText({ set }) {
    await ensurePublicRule({ id: GEM_AI_RULE_ELIGIBILITY_ID, title: "Eligibility rules" });
    return await getPublicAiRuleText({ params: { id: GEM_AI_RULE_ELIGIBILITY_ID }, set });
}

export async function listGemAiRules({ cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }
    set.status = 200;
    return { rules: await getAllGemAiRules() };
}

export async function getGemAiRule({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }
    const rule = await getGemAiRuleById({ id: params.id });
    if (!rule) {
        set.status = 404;
        return { error: "AI rule not found" };
    }
    set.status = 200;
    return { rule };
}

export async function addGemAiRule({ body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const title = asTitle(body?.title);
    const text = asBody(body?.body);
    if (!title) {
        set.status = 400;
        return { error: "Title is required" };
    }
    if (text.length > MAX_BODY_CHARS) {
        set.status = 400;
        return { error: "Body is too long" };
    }

    const id = await createGemAiRule({
        title,
        body: text,
        updated_by: gate.currentUser.id,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create AI rule" };
    }

    set.status = 201;
    return { message: "AI rule created", rule: await getGemAiRuleById({ id }) };
}

export async function updateGemAiRule({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existing = await getGemAiRuleById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "AI rule not found" };
    }

    const title = asTitle(body?.title);
    const text = asBody(body?.body);
    if (!title) {
        set.status = 400;
        return { error: "Title is required" };
    }
    if (text.length > MAX_BODY_CHARS) {
        set.status = 400;
        return { error: "Body is too long" };
    }

    await updateGemAiRuleById({
        id: existing.id,
        title,
        body: text,
        updated_by: gate.currentUser.id,
    });

    set.status = 200;
    return {
        message: "AI rule updated",
        rule: await getGemAiRuleById({ id: existing.id }),
    };
}

export async function deleteGemAiRule({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const id = Number(params.id);
    if (id === GEM_AI_RULE_SCOPE_ID || id === GEM_AI_RULE_ELIGIBILITY_ID) {
        set.status = 400;
        return {
            error: "Scope and Eligibility rules cannot be deleted (public /api/scope and /api/rules aliases)",
        };
    }

    const existing = await getGemAiRuleById({ id });
    if (!existing) {
        set.status = 404;
        return { error: "AI rule not found" };
    }

    await deleteGemAiRuleById({ id });
    set.status = 200;
    return { message: "AI rule deleted" };
}
