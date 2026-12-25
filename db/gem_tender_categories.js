import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_CATEGORY_KINDS } from "../constants.js";
import { executeSQLQuery } from "../libs/db.js";

function normalizeKind(kind) {
    const value = String(kind || "").trim().toLowerCase();
    return value === GEM_TENDER_CATEGORY_KINDS.SERVICE
        ? GEM_TENDER_CATEGORY_KINDS.SERVICE
        : GEM_TENDER_CATEGORY_KINDS.PRODUCT;
}

export async function createGemTenderCategory({
    name,
    kind = GEM_TENDER_CATEGORY_KINDS.PRODUCT,
    active = true,
}) {
    const row = {
        name,
        kind: normalizeKind(kind),
        active: !!active,
    };
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_CATEGORIES ${sql(
                row,
                "name",
                "kind",
                "active",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderCategory: ${error}`);
        });
}

/** Quantity columns are no longer used by scans and are left untouched. */
export async function updateGemTenderCategoryById({ id, name, kind, active }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_CATEGORIES
            SET
                name = ${name},
                kind = ${normalizeKind(kind)},
                active = ${!!active}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderCategoryById: ${error}`);
    });
}

export async function deleteGemTenderCategoryById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM GEM_TENDER_CATEGORIES WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteGemTenderCategoryById: ${error}`);
        },
    );
}

export async function getGemTenderCategoryById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM GEM_TENDER_CATEGORIES WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderCategoryById: ${error}`);
            return null;
        });
}

export async function getGemTenderCategoryByName({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_TENDER_CATEGORIES
            WHERE name = ${name}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderCategoryByName: ${error}`);
            return null;
        });
}

/**
 * @param {{ active_only?: boolean }} [options]
 */
export async function getAllGemTenderCategories({ active_only = false } = {}) {
    return await executeSQLQuery((sql) => {
        if (active_only) {
            return sql`
                SELECT
                    GEM_TENDER_CATEGORIES.*,
                    (
                        SELECT COUNT(*)
                        FROM GEM_TENDER_CATEGORY_SEARCH_KEYWORDS
                        WHERE GEM_TENDER_CATEGORY_SEARCH_KEYWORDS.tender_category_id = GEM_TENDER_CATEGORIES.id
                    ) AS keyword_count
                FROM GEM_TENDER_CATEGORIES
                WHERE GEM_TENDER_CATEGORIES.active = TRUE
                ORDER BY GEM_TENDER_CATEGORIES.name ASC
            `;
        }
        return sql`
            SELECT
                GEM_TENDER_CATEGORIES.*,
                (
                    SELECT COUNT(*)
                    FROM GEM_TENDER_CATEGORY_SEARCH_KEYWORDS
                    WHERE GEM_TENDER_CATEGORY_SEARCH_KEYWORDS.tender_category_id = GEM_TENDER_CATEGORIES.id
                ) AS keyword_count
            FROM GEM_TENDER_CATEGORIES
            ORDER BY GEM_TENDER_CATEGORIES.name ASC
        `;
    })
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderCategories: ${error}`);
            return [];
        });
}
