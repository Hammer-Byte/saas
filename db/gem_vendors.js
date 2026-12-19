import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

function parseJsonArray(value) {
    if (Array.isArray(value)) return value;
    if (value == null || value === "") return [];
    try {
        const parsed = typeof value === "string" ? JSON.parse(value) : value;
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function parseVendorContacts(row) {
    if (!row) return row;
    const emails = parseJsonArray(row.emails_json).map((item) => String(item || "").trim()).filter(Boolean);
    const phones = parseJsonArray(row.phones_json)
        .map((item) => {
            if (item && typeof item === "object") {
                const number = String(item.number || "").trim();
                if (!number) return null;
                return { number, whatsapp: !!item.whatsapp };
            }
            const number = String(item || "").trim();
            if (!number) return null;
            return { number, whatsapp: false };
        })
        .filter(Boolean);
    return {
        ...row,
        website: row.website ? String(row.website) : "",
        description: row.description ? String(row.description) : "",
        active: row.active === undefined || row.active === null ? true : !!Number(row.active),
        pending_action: row.pending_action ? String(row.pending_action) : "",
        emails,
        phones,
    };
}

function mapVendorRows(result) {
    return Array.from(result ?? []).map(parseVendorContacts);
}

export async function createGemVendor({
    name,
    website = null,
    description = null,
    active = true,
    pending_action = null,
    emails_json = null,
    phones_json = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_VENDORS ${sql(
                {
                    name,
                    website,
                    description,
                    active: !!active,
                    pending_action,
                    emails_json,
                    phones_json,
                },
                "name",
                "website",
                "description",
                "active",
                "pending_action",
                "emails_json",
                "phones_json",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemVendor: ${error}`);
        });
}

export async function updateGemVendorById({
    id,
    name,
    website = null,
    description = null,
    active = true,
    pending_action = null,
    emails_json = null,
    phones_json = null,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_VENDORS
            SET
                name = ${name},
                website = ${website},
                description = ${description},
                active = ${!!active},
                pending_action = ${pending_action},
                emails_json = ${emails_json},
                phones_json = ${phones_json}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemVendorById: ${error}`);
    });
}

export async function deleteGemVendorById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM GEM_VENDORS WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteGemVendorById: ${error}`);
        },
    );
}

export async function getGemVendorById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_VENDORS
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? parseVendorContacts(result[0]) : null))
        .catch((error) => {
            logger.error(`getGemVendorById: ${error}`);
            return null;
        });
}

export async function getAllGemVendors() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_VENDORS
            ORDER BY name ASC, id ASC
        `,
    )
        .then((result) => mapVendorRows(result))
        .catch((error) => {
            logger.error(`getAllGemVendors: ${error}`);
            return [];
        });
}

export async function getGemVendorCategoryLinksByVendorId({ vendor_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_VENDOR_CATEGORIES.vendor_id,
                GEM_VENDOR_CATEGORIES.tender_category_id,
                GEM_TENDER_CATEGORIES.name AS tender_category_name
            FROM GEM_VENDOR_CATEGORIES
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_VENDOR_CATEGORIES.tender_category_id
            WHERE GEM_VENDOR_CATEGORIES.vendor_id = ${vendor_id}
            ORDER BY GEM_TENDER_CATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemVendorCategoryLinksByVendorId: ${error}`);
            return [];
        });
}

export async function getGemVendorCategoryLinksByVendorIds({ vendor_ids }) {
    if (!vendor_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_VENDOR_CATEGORIES.vendor_id,
                GEM_VENDOR_CATEGORIES.tender_category_id,
                GEM_TENDER_CATEGORIES.name AS tender_category_name
            FROM GEM_VENDOR_CATEGORIES
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_VENDOR_CATEGORIES.tender_category_id
            WHERE GEM_VENDOR_CATEGORIES.vendor_id IN ${sql(vendor_ids)}
            ORDER BY GEM_TENDER_CATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemVendorCategoryLinksByVendorIds: ${error}`);
            return [];
        });
}

export async function deleteGemVendorCategoriesByVendorId({ vendor_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_VENDOR_CATEGORIES
            WHERE vendor_id = ${vendor_id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemVendorCategoriesByVendorId: ${error}`);
    });
}

export async function createGemVendorCategoryLink({ vendor_id, tender_category_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_VENDOR_CATEGORIES ${sql(
                { vendor_id, tender_category_id },
                "vendor_id",
                "tender_category_id",
            )}
        `,
    ).catch((error) => {
        logger.error(`createGemVendorCategoryLink: ${error}`);
    });
}

export async function replaceGemVendorCategories({ vendor_id, tender_category_ids }) {
    await deleteGemVendorCategoriesByVendorId({ vendor_id });
    const ids = [...new Set((tender_category_ids || []).map(Number).filter((id) => id >= 1))];
    for (const tender_category_id of ids) {
        await createGemVendorCategoryLink({ vendor_id, tender_category_id });
    }
}

export async function getGemVendorsByTenderCategoryId({ tender_category_id }) {
    return await getGemVendorsByTenderCategoryIds({
        tender_category_ids: [tender_category_id],
    });
}

export async function getGemVendorsByTenderCategoryIds({ tender_category_ids }) {
    const ids = [...new Set((tender_category_ids || []).map(Number).filter((id) => id >= 1))];
    if (!ids.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT DISTINCT GEM_VENDORS.*
            FROM GEM_VENDORS
            INNER JOIN GEM_VENDOR_CATEGORIES
                ON GEM_VENDOR_CATEGORIES.vendor_id = GEM_VENDORS.id
            WHERE GEM_VENDOR_CATEGORIES.tender_category_id IN ${sql(ids)}
            ORDER BY GEM_VENDORS.name ASC, GEM_VENDORS.id ASC
        `,
    )
        .then((result) => mapVendorRows(result))
        .catch((error) => {
            logger.error(`getGemVendorsByTenderCategoryIds: ${error}`);
            return [];
        });
}

export async function getGemVendorIdsMappedToCategory({
    vendor_ids,
    tender_category_id,
}) {
    return await getGemVendorIdsMappedToCategories({
        vendor_ids,
        tender_category_ids: [tender_category_id],
    });
}

export async function getGemVendorIdsMappedToCategories({
    vendor_ids,
    tender_category_ids,
}) {
    const ids = [...new Set((vendor_ids || []).map(Number).filter((id) => id >= 1))];
    const categoryIds = [
        ...new Set((tender_category_ids || []).map(Number).filter((id) => id >= 1)),
    ];
    if (!ids.length || !categoryIds.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT DISTINCT vendor_id
            FROM GEM_VENDOR_CATEGORIES
            WHERE tender_category_id IN ${sql(categoryIds)}
              AND vendor_id IN ${sql(ids)}
        `,
    )
        .then((result) =>
            Array.from(result ?? [])
                .map((row) => Number(row.vendor_id))
                .filter((id) => id >= 1),
        )
        .catch((error) => {
            logger.error(`getGemVendorIdsMappedToCategories: ${error}`);
            return [];
        });
}

export async function getGemTenderVendorsByTenderId({ gem_tender_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_VENDORS.gem_tender_id,
                GEM_TENDER_VENDORS.vendor_id,
                GEM_VENDORS.name AS vendor_name
            FROM GEM_TENDER_VENDORS
            INNER JOIN GEM_VENDORS
                ON GEM_VENDORS.id = GEM_TENDER_VENDORS.vendor_id
            WHERE GEM_TENDER_VENDORS.gem_tender_id = ${gem_tender_id}
            ORDER BY GEM_VENDORS.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTenderVendorsByTenderId: ${error}`);
            return [];
        });
}

export async function getGemTenderVendorsByTenderIds({ tender_ids }) {
    if (!tender_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_VENDORS.gem_tender_id,
                GEM_TENDER_VENDORS.vendor_id,
                GEM_VENDORS.name AS vendor_name
            FROM GEM_TENDER_VENDORS
            INNER JOIN GEM_VENDORS
                ON GEM_VENDORS.id = GEM_TENDER_VENDORS.vendor_id
            WHERE GEM_TENDER_VENDORS.gem_tender_id IN ${sql(tender_ids)}
            ORDER BY GEM_VENDORS.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTenderVendorsByTenderIds: ${error}`);
            return [];
        });
}

export async function deleteGemTenderVendorsByTenderId({ gem_tender_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_VENDORS
            WHERE gem_tender_id = ${gem_tender_id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemTenderVendorsByTenderId: ${error}`);
    });
}

export async function createGemTenderVendorLink({ gem_tender_id, vendor_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_VENDORS ${sql(
                { gem_tender_id, vendor_id },
                "gem_tender_id",
                "vendor_id",
            )}
        `,
    ).catch((error) => {
        logger.error(`createGemTenderVendorLink: ${error}`);
    });
}

export async function replaceGemTenderVendors({ gem_tender_id, vendor_ids }) {
    await deleteGemTenderVendorsByTenderId({ gem_tender_id });
    const ids = [...new Set((vendor_ids || []).map(Number).filter((id) => id >= 1))];
    for (const vendor_id of ids) {
        await createGemTenderVendorLink({ gem_tender_id, vendor_id });
    }
}

export async function pruneGemTenderVendorsNotInCategory({
    gem_tender_id,
    tender_category_id,
}) {
    return await pruneGemTenderVendorsNotInCategories({
        gem_tender_id,
        tender_category_ids: tender_category_id != null ? [tender_category_id] : [],
    });
}

export async function pruneGemTenderVendorsNotInCategories({
    gem_tender_id,
    tender_category_ids,
}) {
    if (!(Number(gem_tender_id) >= 1)) {
        return;
    }
    const categoryIds = [
        ...new Set((tender_category_ids || []).map(Number).filter((id) => id >= 1)),
    ];
    if (!categoryIds.length) {
        await deleteGemTenderVendorsByTenderId({ gem_tender_id });
        return;
    }
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_VENDORS
            WHERE gem_tender_id = ${gem_tender_id}
              AND vendor_id NOT IN (
                    SELECT vendor_id
                    FROM GEM_VENDOR_CATEGORIES
                    WHERE tender_category_id IN ${sql(categoryIds)}
              )
        `,
    ).catch((error) => {
        logger.error(`pruneGemTenderVendorsNotInCategories: ${error}`);
    });
}

export async function deleteGemVendorCategoriesByCategoryId({ tender_category_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_VENDOR_CATEGORIES
            WHERE tender_category_id = ${tender_category_id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemVendorCategoriesByCategoryId: ${error}`);
    });
}

export async function replaceGemCategoryVendors({ tender_category_id, vendor_ids }) {
    await deleteGemVendorCategoriesByCategoryId({ tender_category_id });
    const ids = [...new Set((vendor_ids || []).map(Number).filter((id) => id >= 1))];
    for (const vendor_id of ids) {
        await createGemVendorCategoryLink({ vendor_id, tender_category_id });
    }
}

export async function getGemVendorCategoryLinksByCategoryIds({ category_ids }) {
    if (!category_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_VENDOR_CATEGORIES.vendor_id,
                GEM_VENDOR_CATEGORIES.tender_category_id,
                GEM_VENDORS.name AS vendor_name
            FROM GEM_VENDOR_CATEGORIES
            INNER JOIN GEM_VENDORS
                ON GEM_VENDORS.id = GEM_VENDOR_CATEGORIES.vendor_id
            WHERE GEM_VENDOR_CATEGORIES.tender_category_id IN ${sql(category_ids)}
            ORDER BY GEM_VENDORS.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemVendorCategoryLinksByCategoryIds: ${error}`);
            return [];
        });
}

/** Attach vendor_ids / vendor_names onto category rows. */
export async function attachVendorsToCategories(categories) {
    const list = Array.from(categories || []);
    if (!list.length) {
        return [];
    }
    const links = await getGemVendorCategoryLinksByCategoryIds({
        category_ids: list.map((row) => Number(row.id)).filter((id) => id >= 1),
    });
    const byCategory = new Map();
    for (const link of links) {
        const id = Number(link.tender_category_id);
        if (!byCategory.has(id)) {
            byCategory.set(id, []);
        }
        byCategory.get(id).push(link);
    }
    return list.map((category) => {
        const mapped = byCategory.get(Number(category.id)) || [];
        return {
            ...category,
            vendor_ids: mapped.map((row) => Number(row.vendor_id)),
            vendor_names: mapped.map((row) => row.vendor_name),
        };
    });
}

/** Attach category_ids / category_names onto vendor rows. */
export async function attachCategoriesToVendors(vendors) {
    const list = Array.from(vendors || []);
    if (!list.length) {
        return [];
    }
    const links = await getGemVendorCategoryLinksByVendorIds({
        vendor_ids: list.map((row) => Number(row.id)).filter((id) => id >= 1),
    });
    const byVendor = new Map();
    for (const link of links) {
        const id = Number(link.vendor_id);
        if (!byVendor.has(id)) {
            byVendor.set(id, []);
        }
        byVendor.get(id).push(link);
    }
    return list.map((vendor) => {
        const mapped = byVendor.get(Number(vendor.id)) || [];
        return {
            ...vendor,
            category_ids: mapped.map((row) => Number(row.tender_category_id)),
            category_names: mapped.map((row) => row.tender_category_name),
        };
    });
}
