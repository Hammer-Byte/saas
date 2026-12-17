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
    quantity_applicable = false,
    quantity_min = null,
    quantity_max = null,
}) {
    const row = {
        name,
        kind: normalizeKind(kind),
        active: !!active,
        quantity_applicable: !!quantity_applicable,
        quantity_min: quantity_applicable ? quantity_min : null,
        quantity_max: quantity_applicable ? quantity_max : null,
    };
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_CATEGORIES ${sql(
                row,
                "name",
                "kind",
                "active",
                "quantity_applicable",
                "quantity_min",
                "quantity_max",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderCategory: ${error}`);
        });
}

export async function updateGemTenderCategoryById({
    id,
    name,
    kind,
    active,
    quantity_applicable,
    quantity_min,
    quantity_max,
}) {
    const applicable = !!quantity_applicable;
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_CATEGORIES
            SET
                name = ${name},
                kind = ${normalizeKind(kind)},
                active = ${!!active},
                quantity_applicable = ${applicable},
                quantity_min = ${applicable ? quantity_min : null},
                quantity_max = ${applicable ? quantity_max : null}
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
                        FROM GEM_TENDER_CATEGORY_PHRASES
                        WHERE GEM_TENDER_CATEGORY_PHRASES.tender_category_id = GEM_TENDER_CATEGORIES.id
                    ) AS phrase_count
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
                    FROM GEM_TENDER_CATEGORY_PHRASES
                    WHERE GEM_TENDER_CATEGORY_PHRASES.tender_category_id = GEM_TENDER_CATEGORIES.id
                ) AS phrase_count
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

/** Active categories with linked phrases for scan scoring. */
export async function getActiveGemTenderCategoriesWithPhrases() {
    const rows = await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_CATEGORIES.id AS category_id,
                GEM_TENDER_CATEGORIES.name AS category_name,
                GEM_TENDER_CATEGORIES.kind,
                GEM_TENDER_CATEGORIES.active,
                GEM_TENDER_CATEGORIES.quantity_applicable,
                GEM_TENDER_CATEGORIES.quantity_min,
                GEM_TENDER_CATEGORIES.quantity_max,
                GEM_IN_SCOPE_PHRASES.id AS phrase_id,
                GEM_IN_SCOPE_PHRASES.phrase
            FROM GEM_TENDER_CATEGORIES
            LEFT JOIN GEM_TENDER_CATEGORY_PHRASES
                ON GEM_TENDER_CATEGORY_PHRASES.tender_category_id = GEM_TENDER_CATEGORIES.id
            LEFT JOIN GEM_IN_SCOPE_PHRASES
                ON GEM_IN_SCOPE_PHRASES.id = GEM_TENDER_CATEGORY_PHRASES.phrase_id
            WHERE GEM_TENDER_CATEGORIES.active = TRUE
            ORDER BY GEM_TENDER_CATEGORIES.id ASC, GEM_IN_SCOPE_PHRASES.phrase ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getActiveGemTenderCategoriesWithPhrases: ${error}`);
            return null;
        });

    if (rows == null) return null;

    const byId = new Map();
    for (const row of rows) {
        const id = Number(row.category_id);
        if (!(id >= 1)) continue;
        if (!byId.has(id)) {
            byId.set(id, {
                id,
                name: row.category_name,
                kind: row.kind,
                active: !!Number(row.active),
                quantity_applicable: !!Number(row.quantity_applicable),
                quantity_min: row.quantity_min == null ? null : Number(row.quantity_min),
                quantity_max: row.quantity_max == null ? null : Number(row.quantity_max),
                phrases: [],
            });
        }
        if (row.phrase_id != null && row.phrase) {
            byId.get(id).phrases.push({
                id: Number(row.phrase_id),
                phrase: row.phrase,
            });
        }
    }
    return [...byId.values()];
}
