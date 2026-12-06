import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemOutOfScopePhrase({ phrase, created_by = null }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_OUT_OF_SCOPE_PHRASES ${sql(
                { phrase, created_by },
                "phrase",
                "created_by",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemOutOfScopePhrase: ${error}`);
        });
}

export async function updateGemOutOfScopePhraseById({ id, phrase }) {
    return await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_OUT_OF_SCOPE_PHRASES
            SET phrase = ${phrase}
            WHERE id = ${id}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`updateGemOutOfScopePhraseById: ${error}`);
            return false;
        });
}

export async function deleteGemOutOfScopePhraseById({ id }) {
    await executeSQLQuery(
        (sql) => sql`DELETE FROM GEM_OUT_OF_SCOPE_PHRASES WHERE id = ${id}`,
    ).catch((error) => {
        logger.error(`deleteGemOutOfScopePhraseById: ${error}`);
    });
}

export async function getGemOutOfScopePhraseById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM GEM_OUT_OF_SCOPE_PHRASES WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemOutOfScopePhraseById: ${error}`);
            return null;
        });
}

export async function getAllGemOutOfScopePhrases() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT * FROM GEM_OUT_OF_SCOPE_PHRASES
            ORDER BY phrase ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemOutOfScopePhrases: ${error}`);
            return [];
        });
}
