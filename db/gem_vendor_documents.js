import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemVendorDocument({
    vendor_id,
    media_id,
    description = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_VENDOR_DOCUMENTS ${sql(
                { vendor_id, media_id, description },
                "vendor_id",
                "media_id",
                "description",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemVendorDocument: ${error}`);
        });
}

export async function getGemVendorDocumentById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_VENDOR_DOCUMENTS.*,
                MEDIA.name AS media_name
            FROM GEM_VENDOR_DOCUMENTS
            INNER JOIN MEDIA ON MEDIA.id = GEM_VENDOR_DOCUMENTS.media_id
            WHERE GEM_VENDOR_DOCUMENTS.id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemVendorDocumentById: ${error}`);
            return null;
        });
}

export async function getGemVendorDocumentByMediaId({ media_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_VENDOR_DOCUMENTS.*,
                MEDIA.name AS media_name
            FROM GEM_VENDOR_DOCUMENTS
            INNER JOIN MEDIA ON MEDIA.id = GEM_VENDOR_DOCUMENTS.media_id
            WHERE GEM_VENDOR_DOCUMENTS.media_id = ${media_id}
            ORDER BY GEM_VENDOR_DOCUMENTS.id DESC
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemVendorDocumentByMediaId: ${error}`);
            return null;
        });
}

export async function getGemVendorDocumentsByVendorId({ vendor_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_VENDOR_DOCUMENTS.*,
                MEDIA.name AS media_name
            FROM GEM_VENDOR_DOCUMENTS
            INNER JOIN MEDIA ON MEDIA.id = GEM_VENDOR_DOCUMENTS.media_id
            WHERE GEM_VENDOR_DOCUMENTS.vendor_id = ${vendor_id}
            ORDER BY GEM_VENDOR_DOCUMENTS.created_on DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemVendorDocumentsByVendorId: ${error}`);
            return [];
        });
}

export async function updateGemVendorDocumentById({ id, description = null }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_VENDOR_DOCUMENTS
            SET description = ${description}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemVendorDocumentById: ${error}`);
    });
}

export async function deleteGemVendorDocumentById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM GEM_VENDOR_DOCUMENTS WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteGemVendorDocumentById: ${error}`);
        },
    );
}

export async function countGemVendorDocumentsByMediaId({ media_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT COUNT(*) AS count
            FROM GEM_VENDOR_DOCUMENTS
            WHERE media_id = ${media_id}
        `,
    )
        .then((result) => Number(result?.[0]?.count || 0))
        .catch((error) => {
            logger.error(`countGemVendorDocumentsByMediaId: ${error}`);
            return 0;
        });
}

/** Map of vendor_id → document count for the given vendors. */
export async function countGemVendorDocumentsByVendorIds({ vendor_ids }) {
    const ids = [...new Set((vendor_ids || []).map(Number).filter((id) => id >= 1))];
    if (!ids.length) {
        return new Map();
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT vendor_id, COUNT(*) AS count
            FROM GEM_VENDOR_DOCUMENTS
            WHERE vendor_id IN ${sql(ids)}
            GROUP BY vendor_id
        `,
    )
        .then((result) => {
            const map = new Map();
            for (const row of result ?? []) {
                map.set(Number(row.vendor_id), Number(row.count || 0));
            }
            return map;
        })
        .catch((error) => {
            logger.error(`countGemVendorDocumentsByVendorIds: ${error}`);
            return new Map();
        });
}
