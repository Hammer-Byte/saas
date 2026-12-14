import { AUTHORITIES } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import { executeSQLQuery } from "../libs/db.js";
import {
    countAiRulesByTabId,
    createAiRuleTab,
    deleteAiRuleTabById,
    getAiRuleTabById,
    getAiRuleTabBySlug,
    getAllAiRuleTabs,
    updateAiRuleTabById,
} from "../db/ai_rule_tabs.js";
import {
    createAiRule,
    deleteAiRuleById,
    getAiRuleById,
    getAiRulesByTabId,
    getAllAiRules,
    updateAiRuleById,
} from "../db/ai_rules.js";
import { getCurrentUser } from "./authentication.js";

const MAX_BODY_CHARS = 100000;
const MAX_TITLE_CHARS = 255;
const MAX_TAB_NAME = 128;
/** Reserved public aliases: /api/scope → 1, /api/rules → 2. */
export const AI_RULE_SCOPE_ID = 1;
export const AI_RULE_ELIGIBILITY_ID = 2;
export const AI_RULE_TAB_GEM_SLUG = "gem";

export function canUseAiRuleEngine(currentUser) {
    if (!currentUser?.id) return false;
    if (currentUser.super_admin) return true;
    return hasAuthority(currentUser.authorities, AUTHORITIES.USE_PAGE_AI_RULE_ENGINE);
}

async function requireManager({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!canUseAiRuleEngine(currentUser)) {
        set.status = 403;
        return { error: "Missing authority", currentUser };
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

function asTabName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, MAX_TAB_NAME);
}

function slugify(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64);
}

async function ensurePublicRule({ id, title, tab_id }) {
    let rule = await getAiRuleById({ id });
    if (rule) return rule;
    await executeSQLQuery(
        (sql) => sql`
            INSERT IGNORE INTO AI_RULES (id, tab_id, title, body)
            VALUES (${id}, ${tab_id}, ${title}, ${""})
        `,
    ).catch(() => {});
    return await getAiRuleById({ id });
}

export async function ensureGemAiRuleTab() {
    let tab = await getAiRuleTabBySlug({ slug: AI_RULE_TAB_GEM_SLUG });
    if (tab) return tab;
    const id = await createAiRuleTab({ name: "GEM", slug: AI_RULE_TAB_GEM_SLUG, sort_order: 0 });
    if (id) return await getAiRuleTabById({ id });
    return await getAiRuleTabBySlug({ slug: AI_RULE_TAB_GEM_SLUG });
}

/** Public plain-text body for a rule id. */
export async function getPublicAiRuleText({ params, set }) {
    const id = Number(params?.id || 0);
    if (!(id >= 1)) {
        set.status = 404;
        return "Not found";
    }
    const rule = await getAiRuleById({ id });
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
    const gemTab = await ensureGemAiRuleTab();
    await ensurePublicRule({
        id: AI_RULE_SCOPE_ID,
        title: "Scope",
        tab_id: gemTab?.id || 1,
    });
    return await getPublicAiRuleText({ params: { id: AI_RULE_SCOPE_ID }, set });
}

/** Alias: /api/rules → AI rule 2. */
export async function getPublicRulesText({ set }) {
    const gemTab = await ensureGemAiRuleTab();
    await ensurePublicRule({
        id: AI_RULE_ELIGIBILITY_ID,
        title: "Eligibility rules",
        tab_id: gemTab?.id || 1,
    });
    return await getPublicAiRuleText({ params: { id: AI_RULE_ELIGIBILITY_ID }, set });
}

// ---------- Tabs ----------

export async function listAiRuleTabs({ cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };
    set.status = 200;
    return { tabs: await getAllAiRuleTabs() };
}

export async function addAiRuleTab({ body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const name = asTabName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Tab name is required" };
    }
    let slug = slugify(body?.slug || name);
    if (!slug) {
        set.status = 400;
        return { error: "Tab slug is required" };
    }
    if (await getAiRuleTabBySlug({ slug })) {
        set.status = 400;
        return { error: "A tab with this slug already exists" };
    }

    const id = await createAiRuleTab({
        name,
        slug,
        sort_order: Number(body?.sort_order) || 0,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create tab" };
    }
    set.status = 201;
    return { message: "Tab created", tab: await getAiRuleTabById({ id }) };
}

export async function updateAiRuleTab({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const existing = await getAiRuleTabById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Tab not found" };
    }

    const name = asTabName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Tab name is required" };
    }

    let slug = slugify(body?.slug || name);
    if (!slug) {
        set.status = 400;
        return { error: "Tab slug is required" };
    }
    if (existing.slug === AI_RULE_TAB_GEM_SLUG && slug !== AI_RULE_TAB_GEM_SLUG) {
        set.status = 400;
        return { error: "The GEM tab slug cannot be changed" };
    }
    const clash = await getAiRuleTabBySlug({ slug });
    if (clash && Number(clash.id) !== Number(existing.id)) {
        set.status = 400;
        return { error: "A tab with this slug already exists" };
    }

    await updateAiRuleTabById({
        id: existing.id,
        name,
        slug,
        sort_order: Number(body?.sort_order) || 0,
    });
    set.status = 200;
    return { message: "Tab updated", tab: await getAiRuleTabById({ id: existing.id }) };
}

export async function deleteAiRuleTab({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const existing = await getAiRuleTabById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "Tab not found" };
    }
    if (existing.slug === AI_RULE_TAB_GEM_SLUG) {
        set.status = 400;
        return { error: "The GEM tab cannot be deleted" };
    }
    const ruleCount = await countAiRulesByTabId({ tab_id: existing.id });
    if (ruleCount > 0) {
        set.status = 400;
        return { error: "Move or delete rules in this tab before deleting it" };
    }
    await deleteAiRuleTabById({ id: existing.id });
    set.status = 200;
    return { message: "Tab deleted" };
}

// ---------- Rules ----------

export async function listAiRules({ cookie, set, query }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const tabId = Number(query?.tab_id || 0);
    const rules =
        tabId >= 1 ? await getAiRulesByTabId({ tab_id: tabId }) : await getAllAiRules();
    set.status = 200;
    return { rules };
}

export async function getAiRule({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };
    const rule = await getAiRuleById({ id: params.id });
    if (!rule) {
        set.status = 404;
        return { error: "AI rule not found" };
    }
    set.status = 200;
    return { rule };
}

export async function addAiRule({ body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const tabId = Number(body?.tab_id || 0);
    if (!(tabId >= 1)) {
        set.status = 400;
        return { error: "Tab is required" };
    }
    const tab = await getAiRuleTabById({ id: tabId });
    if (!tab) {
        set.status = 400;
        return { error: "Tab not found" };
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

    const id = await createAiRule({
        tab_id: tabId,
        title,
        body: text,
        updated_by: gate.currentUser.id,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create AI rule" };
    }
    set.status = 201;
    return { message: "AI rule created", rule: await getAiRuleById({ id }) };
}

export async function updateAiRule({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const existing = await getAiRuleById({ id: params.id });
    if (!existing) {
        set.status = 404;
        return { error: "AI rule not found" };
    }

    const tabId = Number(body?.tab_id || existing.tab_id || 0);
    if (!(tabId >= 1)) {
        set.status = 400;
        return { error: "Tab is required" };
    }
    const tab = await getAiRuleTabById({ id: tabId });
    if (!tab) {
        set.status = 400;
        return { error: "Tab not found" };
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

    await updateAiRuleById({
        id: existing.id,
        tab_id: tabId,
        title,
        body: text,
        updated_by: gate.currentUser.id,
    });
    set.status = 200;
    return {
        message: "AI rule updated",
        rule: await getAiRuleById({ id: existing.id }),
    };
}

export async function deleteAiRule({ params, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const id = Number(params.id);
    if (id === AI_RULE_SCOPE_ID || id === AI_RULE_ELIGIBILITY_ID) {
        set.status = 400;
        return {
            error: "Scope and Eligibility rules cannot be deleted (public /api/scope and /api/rules aliases)",
        };
    }

    const existing = await getAiRuleById({ id });
    if (!existing) {
        set.status = 404;
        return { error: "AI rule not found" };
    }
    await deleteAiRuleById({ id });
    set.status = 200;
    return { message: "AI rule deleted" };
}
