import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getAllGemTenderCategoryKeywordsByCategoryId({ tender_category_id }) {
    const categoryId = Number(tender_category_id);
    if (!(categoryId >= 1)) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT keyword
            FROM GEM_TENDER_CATEGORY_KEYWORDS
            WHERE tender_category_id = ${categoryId}
            ORDER BY keyword ASC
        `,
    )
        .then((result) => Array.from(result ?? []).map((row) => row.keyword))
        .catch((error) => {
            logger.error(`getAllGemTenderCategoryKeywordsByCategoryId: ${error}`);
            return [];
        });
}

/** Adds keywords to a category; existing ones are ignored. Returns false when a query failed. */
export async function createGemTenderCategoryKeywords({ tender_category_id, keywords = [] }) {
    const categoryId = Number(tender_category_id);
    if (!(categoryId >= 1)) return false;
    try {
        for (const keyword of keywords) {
            await executeSQLQuery(
                (sql) => sql`
                    INSERT IGNORE INTO GEM_TENDER_CATEGORY_KEYWORDS (tender_category_id, keyword)
                    VALUES (${categoryId}, ${keyword})
                `,
            );
        }
        return true;
    } catch (error) {
        logger.error(`createGemTenderCategoryKeywords: ${error}`);
        return false;
    }
}

export async function deleteGemTenderCategoryKeywordByName({ tender_category_id, keyword }) {
    return await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_CATEGORY_KEYWORDS
            WHERE tender_category_id = ${Number(tender_category_id)} AND keyword = ${keyword}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`deleteGemTenderCategoryKeywordByName: ${error}`);
            return false;
        });
}

/** Old phrase links as { tender_category_id, phrase } rows, for the one-off migration script. */
export async function getAllGemCategoryPhraseLinksForMigration() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT GEM_TENDER_CATEGORY_PHRASES.tender_category_id, GEM_IN_SCOPE_PHRASES.phrase
            FROM GEM_TENDER_CATEGORY_PHRASES
            INNER JOIN GEM_IN_SCOPE_PHRASES
                ON GEM_IN_SCOPE_PHRASES.id = GEM_TENDER_CATEGORY_PHRASES.phrase_id
        `,
    ).then((result) => Array.from(result ?? []));
}
