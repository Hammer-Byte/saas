import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getAllGemAiTextExclusions() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, name, pattern, flags, active
            FROM GEM_AI_TEXT_EXCLUSIONS
            ORDER BY id
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemAiTextExclusions: ${error}`);
            return [];
        });
}

/** Active rules in id order: the order they are applied in. */
export async function getActiveGemAiTextExclusions() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, name, pattern, flags
            FROM GEM_AI_TEXT_EXCLUSIONS
            WHERE active = 1
            ORDER BY id
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getActiveGemAiTextExclusions: ${error}`);
            return [];
        });
}

export async function getGemAiTextExclusionById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, name, pattern, flags, active
            FROM GEM_AI_TEXT_EXCLUSIONS
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemAiTextExclusionById: ${error}`);
            return null;
        });
}

export async function getGemAiTextExclusionByName({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id FROM GEM_AI_TEXT_EXCLUSIONS WHERE name = ${name}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemAiTextExclusionByName: ${error}`);
            return null;
        });
}

export async function createGemAiTextExclusion({ name, pattern, flags, active = true, updated_by = null }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_AI_TEXT_EXCLUSIONS (name, pattern, flags, active, updated_by)
            VALUES (${name}, ${pattern}, ${flags}, ${active ? 1 : 0}, ${updated_by})
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemAiTextExclusion: ${error}`);
        });
}

export async function updateGemAiTextExclusionById({ id, name, pattern, flags, active, updated_by = null }) {
    return await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_AI_TEXT_EXCLUSIONS
            SET name = ${name}, pattern = ${pattern}, flags = ${flags}, active = ${active ? 1 : 0}, updated_by = ${updated_by}
            WHERE id = ${id}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`updateGemAiTextExclusionById: ${error}`);
            return false;
        });
}

export async function deleteGemAiTextExclusionById({ id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_AI_TEXT_EXCLUSIONS WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemAiTextExclusionById: ${error}`);
    });
}
