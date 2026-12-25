import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_MAX_ASSIGNED_CATEGORIES } from "../constants.js";
import { executeSQLQuery } from "../libs/db.js";

function parsePhrasesJson(value) {
    if (Array.isArray(value)) {
        return value.map((item) => String(item || "").trim()).filter(Boolean);
    }
    if (value == null || value === "") return [];
    try {
        const parsed = typeof value === "string" ? JSON.parse(value) : value;
        return Array.isArray(parsed)
            ? parsed.map((item) => String(item || "").trim()).filter(Boolean)
            : [];
    } catch {
        return [];
    }
}

function mapAssignedRow(row) {
    return {
        gem_tender_id: Number(row.gem_tender_id),
        tender_category_id: Number(row.tender_category_id),
        rank_order: Number(row.rank_order) || 0,
        hit_count: Number(row.hit_count) || 0,
        matched_phrases: parsePhrasesJson(row.matched_phrases_json),
        name: String(row.name || "").trim(),
        kind: row.kind || null,
    };
}

function fallbackAssignedFromTender(tender) {
    const categoryId = Number(tender?.tender_category_id);
    if (!(categoryId >= 1)) return [];
    return [
        {
            gem_tender_id: Number(tender.id),
            tender_category_id: categoryId,
            rank_order: 1,
            hit_count: 0,
            matched_phrases: parsePhrasesJson(tender.in_scope_phrases_json),
            name: String(tender.tender_category_name || "").trim(),
            kind: tender.tender_category_kind || null,
        },
    ];
}

export async function getGemTenderAssignedCategoriesByTenderId({ gem_tender_id }) {
    const tenderId = Number(gem_tender_id);
    if (!(tenderId >= 1)) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id,
                GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id,
                GEM_TENDER_ASSIGNED_CATEGORIES.rank_order,
                GEM_TENDER_ASSIGNED_CATEGORIES.hit_count,
                GEM_TENDER_ASSIGNED_CATEGORIES.matched_phrases_json,
                GEM_TENDER_CATEGORIES.name,
                GEM_TENDER_CATEGORIES.kind
            FROM GEM_TENDER_ASSIGNED_CATEGORIES
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id
            WHERE GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id = ${tenderId}
            ORDER BY
                GEM_TENDER_ASSIGNED_CATEGORIES.rank_order ASC,
                GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id ASC
        `,
    )
        .then((result) => Array.from(result ?? []).map(mapAssignedRow))
        .catch((error) => {
            logger.error(`getGemTenderAssignedCategoriesByTenderId: ${error}`);
            return [];
        });
}

export async function getGemTenderAssignedCategoriesByTenderIds({ tender_ids }) {
    const ids = [...new Set((tender_ids || []).map(Number).filter((id) => id >= 1))];
    if (!ids.length) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id,
                GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id,
                GEM_TENDER_ASSIGNED_CATEGORIES.rank_order,
                GEM_TENDER_ASSIGNED_CATEGORIES.hit_count,
                GEM_TENDER_ASSIGNED_CATEGORIES.matched_phrases_json,
                GEM_TENDER_CATEGORIES.name,
                GEM_TENDER_CATEGORIES.kind
            FROM GEM_TENDER_ASSIGNED_CATEGORIES
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id
            WHERE GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id IN ${sql(ids)}
            ORDER BY
                GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id ASC,
                GEM_TENDER_ASSIGNED_CATEGORIES.rank_order ASC,
                GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id ASC
        `,
    )
        .then((result) => Array.from(result ?? []).map(mapAssignedRow))
        .catch((error) => {
            logger.error(`getGemTenderAssignedCategoriesByTenderIds: ${error}`);
            return [];
        });
}

export async function replaceGemTenderAssignedCategories({
    gem_tender_id,
    categories = [],
}) {
    const tenderId = Number(gem_tender_id);
    if (!(tenderId >= 1)) {
        throw new Error("replaceGemTenderAssignedCategories: invalid gem_tender_id");
    }

    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_ASSIGNED_CATEGORIES
            WHERE gem_tender_id = ${tenderId}
        `,
    ).catch((error) => {
        logger.error(`replaceGemTenderAssignedCategories delete: ${error}`);
    });

    const rows = [];
    const seen = new Set();
    for (const [index, item] of (categories || []).entries()) {
        const categoryId = Number(item?.tender_category_id ?? item?.id ?? item);
        if (!(categoryId >= 1) || seen.has(categoryId)) continue;
        seen.add(categoryId);
        const phrases = parsePhrasesJson(
            item?.matched_phrases_json ?? item?.matched_phrases ?? item?.matchedPhrases,
        );
        rows.push({
            gem_tender_id: tenderId,
            tender_category_id: categoryId,
            rank_order:
                Number(item?.rank_order) >= 1 ? Number(item.rank_order) : index + 1,
            hit_count: Number(item?.hit_count ?? item?.hitCount) || 0,
            matched_phrases_json: phrases.length ? JSON.stringify(phrases) : null,
        });
        if (rows.length >= GEM_TENDER_MAX_ASSIGNED_CATEGORIES) break;
    }

    for (const row of rows) {
        await executeSQLQuery(
            (sql) => sql`
                INSERT INTO GEM_TENDER_ASSIGNED_CATEGORIES ${sql(
                    row,
                    "gem_tender_id",
                    "tender_category_id",
                    "rank_order",
                    "hit_count",
                    "matched_phrases_json",
                )}
            `,
        ).catch((error) => {
            logger.error(`replaceGemTenderAssignedCategories insert: ${error}`);
        });
    }
}

/**
 * Adds categories to a tender that already exists (a later keyword search found it again). Never removes or
 * changes a link it already has; a tender whose only category is the primary tender_category_id gets that
 * one written as a link first, so it does not disappear from the list. Respects the category maximum.
 * Returns the number of links added.
 */
export async function createGemTenderAssignedCategories({ gem_tender_id, category_ids = [] }) {
    const tenderId = Number(gem_tender_id);
    const wanted = [...new Set((category_ids || []).map(Number).filter((id) => id >= 1))];
    if (!(tenderId >= 1) || !wanted.length) return 0;
    try {
        const existingLinks = Array.from(
            (await executeSQLQuery(
                (sql) => sql`
                    SELECT tender_category_id, rank_order
                    FROM GEM_TENDER_ASSIGNED_CATEGORIES
                    WHERE gem_tender_id = ${tenderId}
                `,
            )) ?? [],
        );
        const linked = new Set(existingLinks.map((row) => Number(row.tender_category_id)));
        let nextRank = existingLinks.reduce((max, row) => Math.max(max, Number(row.rank_order) || 0), 0);

        const toAdd = [];
        if (!linked.size) {
            const [tender] = Array.from(
                (await executeSQLQuery(
                    (sql) => sql`SELECT tender_category_id FROM GEM_TENDERS WHERE id = ${tenderId}`,
                )) ?? [],
            );
            const primaryId = Number(tender?.tender_category_id);
            if (primaryId >= 1) {
                toAdd.push(primaryId);
                linked.add(primaryId);
            }
        }
        for (const id of wanted) {
            if (!linked.has(id)) {
                toAdd.push(id);
                linked.add(id);
            }
        }
        const room = Math.max(0, GEM_TENDER_MAX_ASSIGNED_CATEGORIES - existingLinks.length);
        const rows = toAdd.slice(0, existingLinks.length ? room : GEM_TENDER_MAX_ASSIGNED_CATEGORIES);
        for (const categoryId of rows) {
            nextRank += 1;
            await executeSQLQuery(
                (sql) => sql`
                    INSERT IGNORE INTO GEM_TENDER_ASSIGNED_CATEGORIES
                        (gem_tender_id, tender_category_id, rank_order, hit_count, matched_phrases_json)
                    VALUES (${tenderId}, ${categoryId}, ${nextRank}, 0, NULL)
                `,
            );
        }
        return rows.length;
    } catch (error) {
        logger.error(`createGemTenderAssignedCategories: ${error}`);
        return 0;
    }
}

export async function attachAssignedCategoriesToTenders(tenders) {
    const list = Array.from(tenders || []);
    if (!list.length) return list;

    const links = await getGemTenderAssignedCategoriesByTenderIds({
        tender_ids: list.map((row) => Number(row.id)).filter((id) => id >= 1),
    });
    const byTender = new Map();
    for (const link of links) {
        const tenderId = Number(link.gem_tender_id);
        if (!byTender.has(tenderId)) byTender.set(tenderId, []);
        byTender.get(tenderId).push(link);
    }

    for (const tender of list) {
        const assigned =
            byTender.get(Number(tender.id)) || fallbackAssignedFromTender(tender);
        tender.tender_categories = assigned;
        tender.tender_category_ids = assigned
            .map((row) => Number(row.tender_category_id))
            .filter((id) => id >= 1);
        const names = assigned.map((row) => row.name).filter(Boolean);
        if (names.length) {
            tender.tender_category_name = names.join(", ");
        }
    }
    return list;
}

export async function attachAssignedCategoriesToTender(tender) {
    if (!tender) return tender;
    const [attached] = await attachAssignedCategoriesToTenders([tender]);
    return attached || tender;
}
