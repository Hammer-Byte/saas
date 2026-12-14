import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createAiRuleTab({ name, slug, sort_order = 0 }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO AI_RULE_TABS ${sql(
                { name, slug, sort_order: Number(sort_order) || 0 },
                "name",
                "slug",
                "sort_order",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createAiRuleTab: ${error}`);
        });
}

export async function updateAiRuleTabById({ id, name, slug, sort_order = 0 }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE AI_RULE_TABS
            SET
                name = ${name},
                slug = ${slug},
                sort_order = ${Number(sort_order) || 0}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateAiRuleTabById: ${error}`);
    });
}

export async function deleteAiRuleTabById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM AI_RULE_TABS WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteAiRuleTabById: ${error}`);
        },
    );
}

export async function getAiRuleTabById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM AI_RULE_TABS
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getAiRuleTabById: ${error}`);
            return null;
        });
}

export async function getAiRuleTabBySlug({ slug }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM AI_RULE_TABS
            WHERE slug = ${slug}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getAiRuleTabBySlug: ${error}`);
            return null;
        });
}

export async function getAllAiRuleTabs() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM AI_RULE_TABS
            ORDER BY sort_order ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllAiRuleTabs: ${error}`);
            return [];
        });
}

export async function countAiRulesByTabId({ tab_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT COUNT(*) AS count
            FROM AI_RULES
            WHERE tab_id = ${tab_id}
        `,
    )
        .then((result) => Number(result?.[0]?.count || 0))
        .catch((error) => {
            logger.error(`countAiRulesByTabId: ${error}`);
            return 0;
        });
}
