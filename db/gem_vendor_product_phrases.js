import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

function normalizePhrase(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 255);
}

export async function getProductPhrasesForVendor({ vendor_id }) {
    const vendorId = Number(vendor_id);
    if (!(vendorId >= 1)) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, vendor_id, phrase, created_on
            FROM GEM_VENDOR_PRODUCT_PHRASES
            WHERE vendor_id = ${vendorId}
            ORDER BY phrase ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getProductPhrasesForVendor: ${error}`);
            return [];
        });
}

export async function createVendorProductPhrase({ vendor_id, phrase }) {
    const vendorId = Number(vendor_id);
    const text = normalizePhrase(phrase);
    if (!(vendorId >= 1) || !text) return null;
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_VENDOR_PRODUCT_PHRASES ${sql(
                { vendor_id: vendorId, phrase: text },
                "vendor_id",
                "phrase",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createVendorProductPhrase: ${error}`);
            return null;
        });
}

export async function deleteVendorProductPhrase({ id, vendor_id }) {
    const phraseId = Number(id);
    const vendorId = Number(vendor_id);
    if (!(phraseId >= 1) || !(vendorId >= 1)) return false;
    return await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_VENDOR_PRODUCT_PHRASES
            WHERE id = ${phraseId}
              AND vendor_id = ${vendorId}
        `,
    )
        .then((result) => Number(result?.count || 0) > 0)
        .catch((error) => {
            logger.error(`deleteVendorProductPhrase: ${error}`);
            return false;
        });
}

/**
 * Bulk load for scan: Map<categoryId, Array<{ id, name, phrases: string[] }>>.
 * Only active vendors. Phrases may be empty (single-vendor auto-assign still works).
 */
export async function getActiveVendorsWithProductPhrasesByCategoryIds(categoryIds) {
    const ids = [...new Set((categoryIds || []).map(Number).filter((id) => id >= 1))];
    const byCategory = new Map();
    for (const id of ids) byCategory.set(id, []);
    if (!ids.length) return byCategory;

    const rows = await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_VENDOR_CATEGORIES.tender_category_id AS category_id,
                GEM_VENDORS.id AS vendor_id,
                GEM_VENDORS.name AS vendor_name,
                GEM_VENDOR_PRODUCT_PHRASES.phrase AS phrase
            FROM GEM_VENDOR_CATEGORIES
            INNER JOIN GEM_VENDORS
                ON GEM_VENDORS.id = GEM_VENDOR_CATEGORIES.vendor_id
            LEFT JOIN GEM_VENDOR_PRODUCT_PHRASES
                ON GEM_VENDOR_PRODUCT_PHRASES.vendor_id = GEM_VENDORS.id
            WHERE GEM_VENDOR_CATEGORIES.tender_category_id IN ${sql(ids)}
              AND GEM_VENDORS.active = TRUE
            ORDER BY
                GEM_VENDOR_CATEGORIES.tender_category_id ASC,
                GEM_VENDORS.name ASC,
                GEM_VENDORS.id ASC,
                GEM_VENDOR_PRODUCT_PHRASES.phrase ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getActiveVendorsWithProductPhrasesByCategoryIds: ${error}`);
            return [];
        });

    /** @type {Map<string, { id: number, name: string, phrases: string[] }>} */
    const vendorByKey = new Map();
    for (const row of rows) {
        const categoryId = Number(row.category_id);
        const vendorId = Number(row.vendor_id);
        if (!(categoryId >= 1) || !(vendorId >= 1)) continue;
        const key = `${categoryId}:${vendorId}`;
        let vendor = vendorByKey.get(key);
        if (!vendor) {
            vendor = {
                id: vendorId,
                name: String(row.vendor_name || "").trim() || `Vendor #${vendorId}`,
                phrases: [],
            };
            vendorByKey.set(key, vendor);
            const list = byCategory.get(categoryId);
            if (list) list.push(vendor);
            else byCategory.set(categoryId, [vendor]);
        }
        const phrase = normalizePhrase(row.phrase);
        if (phrase && !vendor.phrases.includes(phrase)) {
            vendor.phrases.push(phrase);
        }
    }

    return byCategory;
}
