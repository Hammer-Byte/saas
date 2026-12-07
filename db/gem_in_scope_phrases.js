import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemInScopePhrase({ phrase, created_by = null }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_IN_SCOPE_PHRASES ${sql(
                { phrase, created_by },
                "phrase",
                "created_by",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemInScopePhrase: ${error}`);
        });
}

export async function updateGemInScopePhraseById({ id, phrase }) {
    return await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_IN_SCOPE_PHRASES
            SET phrase = ${phrase}
            WHERE id = ${id}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`updateGemInScopePhraseById: ${error}`);
            return false;
        });
}

export async function deleteGemInScopePhraseById({ id }) {
    await executeSQLQuery(
        (sql) => sql`DELETE FROM GEM_IN_SCOPE_PHRASES WHERE id = ${id}`,
    ).catch((error) => {
        logger.error(`deleteGemInScopePhraseById: ${error}`);
    });
}

export async function getGemInScopePhraseById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM GEM_IN_SCOPE_PHRASES WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemInScopePhraseById: ${error}`);
            return null;
        });
}

/** All phrases, or null when the query fails (callers must not treat that as "no phrases"). */
export async function getAllGemInScopePhrases() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT * FROM GEM_IN_SCOPE_PHRASES
            ORDER BY phrase ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemInScopePhrases: ${error}`);
            return null;
        });
}
