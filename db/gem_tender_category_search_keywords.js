import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getAllGemTenderCategorySearchKeywordsByCategoryId({ tender_category_id }) {
    const categoryId = Number(tender_category_id);
    if (!(categoryId >= 1)) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT keyword
            FROM GEM_TENDER_CATEGORY_SEARCH_KEYWORDS
            WHERE tender_category_id = ${categoryId}
            ORDER BY keyword ASC
        `,
    )
        .then((result) => Array.from(result ?? []).map((row) => row.keyword))
        .catch((error) => {
            logger.error(`getAllGemTenderCategorySearchKeywordsByCategoryId: ${error}`);
            return [];
        });
}

/** The categories (any, active or not) that already own this keyword text, ignoring upper / lower case. */
export async function getAllGemTenderCategorySearchKeywordOwnersByKeyword({ keyword }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_CATEGORIES.id AS category_id,
                GEM_TENDER_CATEGORIES.name AS category_name
            FROM GEM_TENDER_CATEGORY_SEARCH_KEYWORDS
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDER_CATEGORY_SEARCH_KEYWORDS.tender_category_id
            WHERE LOWER(GEM_TENDER_CATEGORY_SEARCH_KEYWORDS.keyword) = ${String(keyword || "").trim().toLowerCase()}
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderCategorySearchKeywordOwnersByKeyword: ${error}`);
            return [];
        });
}

/** Adds search keywords to a category; ones it already has are ignored. Returns false when a query failed. */
export async function createGemTenderCategorySearchKeywords({ tender_category_id, keywords = [] }) {
    const categoryId = Number(tender_category_id);
    if (!(categoryId >= 1)) return false;
    try {
        for (const keyword of keywords) {
            await executeSQLQuery(
                (sql) => sql`
                    INSERT IGNORE INTO GEM_TENDER_CATEGORY_SEARCH_KEYWORDS (tender_category_id, keyword)
                    VALUES (${categoryId}, ${keyword})
                `,
            );
        }
        return true;
    } catch (error) {
        logger.error(`createGemTenderCategorySearchKeywords: ${error}`);
        return false;
    }
}

export async function deleteGemTenderCategorySearchKeywordByName({ tender_category_id, keyword }) {
    return await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_CATEGORY_SEARCH_KEYWORDS
            WHERE tender_category_id = ${Number(tender_category_id)} AND keyword = ${keyword}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`deleteGemTenderCategorySearchKeywordByName: ${error}`);
            return false;
        });
}

/**
 * Every search keyword of every ACTIVE category, grouped for a scan: one entry per distinct keyword text
 * (case-insensitive) with all the categories that own it. Returns null when the query fails.
 * @returns {Promise<{ keyword: string, categories: { id: number, name: string, kind: string|null }[] }[]|null>}
 */
/** `category_ids` (optional) limits the groups to those categories; a shared keyword keeps only the chosen ones. */
export async function getAllActiveGemSearchKeywordGroups({ category_ids = null } = {}) {
    const rows = await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_CATEGORY_SEARCH_KEYWORDS.keyword,
                GEM_TENDER_CATEGORIES.id AS category_id,
                GEM_TENDER_CATEGORIES.name AS category_name,
                GEM_TENDER_CATEGORIES.kind AS category_kind
            FROM GEM_TENDER_CATEGORY_SEARCH_KEYWORDS
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDER_CATEGORY_SEARCH_KEYWORDS.tender_category_id
            WHERE GEM_TENDER_CATEGORIES.active = TRUE
            ORDER BY GEM_TENDER_CATEGORIES.id ASC, GEM_TENDER_CATEGORY_SEARCH_KEYWORDS.keyword ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllActiveGemSearchKeywordGroups: ${error}`);
            return null;
        });
    if (rows === null) return null;
    const wanted = Array.isArray(category_ids) ? new Set(category_ids.map(Number)) : null;

    const byKeyword = new Map();
    for (const row of rows) {
        if (wanted && !wanted.has(Number(row.category_id))) continue;
        const key = String(row.keyword || "").trim().toLowerCase();
        if (!key) continue;
        if (!byKeyword.has(key)) byKeyword.set(key, { keyword: String(row.keyword).trim(), categories: [] });
        const group = byKeyword.get(key);
        if (!group.categories.some((category) => category.id === Number(row.category_id))) {
            group.categories.push({
                id: Number(row.category_id),
                name: row.category_name,
                kind: row.category_kind || null,
            });
        }
    }
    return [...byKeyword.values()];
}
