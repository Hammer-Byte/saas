import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createAiRule({
    tab_id,
    title,
    body = "",
    updated_by = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO AI_RULES ${sql(
                {
                    tab_id,
                    title,
                    body,
                    updated_by:
                        updated_by != null && Number(updated_by) >= 1
                            ? Number(updated_by)
                            : null,
                },
                "tab_id",
                "title",
                "body",
                "updated_by",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createAiRule: ${error}`);
        });
}

export async function updateAiRuleById({
    id,
    tab_id,
    title,
    body,
    updated_by = null,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE AI_RULES
            SET
                tab_id = ${tab_id},
                title = ${title},
                body = ${body},
                updated_by = ${
                    updated_by != null && Number(updated_by) >= 1
                        ? Number(updated_by)
                        : null
                }
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateAiRuleById: ${error}`);
    });
}

export async function deleteAiRuleById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM AI_RULES WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteAiRuleById: ${error}`);
        },
    );
}

export async function getAiRuleById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                AI_RULES.*,
                AI_RULE_TABS.name AS tab_name,
                AI_RULE_TABS.slug AS tab_slug
            FROM AI_RULES
            LEFT JOIN AI_RULE_TABS ON AI_RULE_TABS.id = AI_RULES.tab_id
            WHERE AI_RULES.id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getAiRuleById: ${error}`);
            return null;
        });
}

export async function getAiRulesByTabId({ tab_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                AI_RULES.*,
                AI_RULE_TABS.name AS tab_name,
                AI_RULE_TABS.slug AS tab_slug
            FROM AI_RULES
            LEFT JOIN AI_RULE_TABS ON AI_RULE_TABS.id = AI_RULES.tab_id
            WHERE AI_RULES.tab_id = ${tab_id}
            ORDER BY AI_RULES.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAiRulesByTabId: ${error}`);
            return [];
        });
}

export async function getAllAiRules() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                AI_RULES.*,
                AI_RULE_TABS.name AS tab_name,
                AI_RULE_TABS.slug AS tab_slug
            FROM AI_RULES
            LEFT JOIN AI_RULE_TABS ON AI_RULE_TABS.id = AI_RULES.tab_id
            ORDER BY AI_RULE_TABS.sort_order ASC, AI_RULES.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllAiRules: ${error}`);
            return [];
        });
}

export async function insertIgnoreAiRule({ id, tab_id, title }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT IGNORE INTO AI_RULES (id, tab_id, title, body)
            VALUES (${id}, ${tab_id}, ${title}, ${""})`
    ).catch((error) => {
        logger.error(`insertIgnoreAiRule: ${error}`);
    });
}
