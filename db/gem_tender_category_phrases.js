import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getPhrasesForTenderCategory({ tender_category_id }) {
    const categoryId = Number(tender_category_id);
    if (!(categoryId >= 1)) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT GEM_IN_SCOPE_PHRASES.*
            FROM GEM_TENDER_CATEGORY_PHRASES
            INNER JOIN GEM_IN_SCOPE_PHRASES
                ON GEM_IN_SCOPE_PHRASES.id = GEM_TENDER_CATEGORY_PHRASES.phrase_id
            WHERE GEM_TENDER_CATEGORY_PHRASES.tender_category_id = ${categoryId}
            ORDER BY GEM_IN_SCOPE_PHRASES.phrase ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getPhrasesForTenderCategory: ${error}`);
            return [];
        });
}

export async function getCategoryIdsForPhrase({ phrase_id }) {
    const phraseId = Number(phrase_id);
    if (!(phraseId >= 1)) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT tender_category_id
            FROM GEM_TENDER_CATEGORY_PHRASES
            WHERE phrase_id = ${phraseId}
        `,
    )
        .then((result) =>
            Array.from(result ?? [])
                .map((row) => Number(row.tender_category_id))
                .filter((id) => id >= 1),
        )
        .catch((error) => {
            logger.error(`getCategoryIdsForPhrase: ${error}`);
            return [];
        });
}

export async function getPhraseCategoryLinks() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_CATEGORY_PHRASES.phrase_id,
                GEM_TENDER_CATEGORY_PHRASES.tender_category_id,
                GEM_TENDER_CATEGORIES.name AS tender_category_name
            FROM GEM_TENDER_CATEGORY_PHRASES
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDER_CATEGORY_PHRASES.tender_category_id
            ORDER BY GEM_TENDER_CATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getPhraseCategoryLinks: ${error}`);
            return [];
        });
}

export async function linkPhraseToTenderCategory({ tender_category_id, phrase_id }) {
    const categoryId = Number(tender_category_id);
    const phraseId = Number(phrase_id);
    if (!(categoryId >= 1) || !(phraseId >= 1)) return false;
    return await executeSQLQuery(
        (sql) => sql`
            INSERT IGNORE INTO GEM_TENDER_CATEGORY_PHRASES ${sql(
                { tender_category_id: categoryId, phrase_id: phraseId },
                "tender_category_id",
                "phrase_id",
            )}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`linkPhraseToTenderCategory: ${error}`);
            return false;
        });
}

export async function unlinkPhraseFromTenderCategory({ tender_category_id, phrase_id }) {
    const categoryId = Number(tender_category_id);
    const phraseId = Number(phrase_id);
    if (!(categoryId >= 1) || !(phraseId >= 1)) return false;
    return await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_CATEGORY_PHRASES
            WHERE tender_category_id = ${categoryId}
              AND phrase_id = ${phraseId}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`unlinkPhraseFromTenderCategory: ${error}`);
            return false;
        });
}

/** Replace all phrase links for a category with the given phrase ids. */
export async function setPhrasesForTenderCategory({ tender_category_id, phrase_ids = [] }) {
    const categoryId = Number(tender_category_id);
    if (!(categoryId >= 1)) return false;
    const ids = [...new Set((phrase_ids || []).map(Number).filter((id) => id >= 1))];

    try {
        await executeSQLQuery(
            (sql) => sql`
                DELETE FROM GEM_TENDER_CATEGORY_PHRASES
                WHERE tender_category_id = ${categoryId}
            `,
        );
        for (const phraseId of ids) {
            await executeSQLQuery(
                (sql) => sql`
                    INSERT INTO GEM_TENDER_CATEGORY_PHRASES ${sql(
                        { tender_category_id: categoryId, phrase_id: phraseId },
                        "tender_category_id",
                        "phrase_id",
                    )}
                `,
            );
        }
        return true;
    } catch (error) {
        logger.error(`setPhrasesForTenderCategory: ${error}`);
        return false;
    }
}
