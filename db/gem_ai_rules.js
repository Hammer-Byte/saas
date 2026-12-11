import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemAiRule({ title, body = "", updated_by = null }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_AI_RULES ${sql(
                {
                    title,
                    body,
                    updated_by:
                        updated_by != null && Number(updated_by) >= 1
                            ? Number(updated_by)
                            : null,
                },
                "title",
                "body",
                "updated_by",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemAiRule: ${error}`);
        });
}

export async function updateGemAiRuleById({ id, title, body, updated_by = null }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_AI_RULES
            SET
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
        logger.error(`updateGemAiRuleById: ${error}`);
    });
}

export async function deleteGemAiRuleById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM GEM_AI_RULES WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteGemAiRuleById: ${error}`);
        },
    );
}

export async function getGemAiRuleById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_AI_RULES
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemAiRuleById: ${error}`);
            return null;
        });
}

export async function getAllGemAiRules() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_AI_RULES
            ORDER BY id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemAiRules: ${error}`);
            return [];
        });
}
