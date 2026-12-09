import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createSupplierCategoryLink({ supplier_id, category_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SUPPLIER_CATEGORY_LINKS ${sql(
                { supplier_id, category_id },
                "supplier_id",
                "category_id",
            )}
        `,
    ).catch((error) => {
        logger.error(`createSupplierCategoryLink: ${error}`);
    });
}

export async function deleteSupplierCategoryLinksBySupplierId({ supplier_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM SUPPLIER_CATEGORY_LINKS
            WHERE supplier_id = ${supplier_id}
        `,
    ).catch((error) => {
        logger.error(`deleteSupplierCategoryLinksBySupplierId: ${error}`);
    });
}

export async function getSupplierCategoryLinksBySupplierId({ supplier_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SUPPLIER_CATEGORY_LINKS.supplier_id,
                SUPPLIER_CATEGORY_LINKS.category_id,
                SUPPLIER_CATEGORIES.name AS category_name
            FROM SUPPLIER_CATEGORY_LINKS
            INNER JOIN SUPPLIER_CATEGORIES
                ON SUPPLIER_CATEGORIES.id = SUPPLIER_CATEGORY_LINKS.category_id
            WHERE SUPPLIER_CATEGORY_LINKS.supplier_id = ${supplier_id}
            ORDER BY SUPPLIER_CATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierCategoryLinksBySupplierId: ${error}`);
            return [];
        });
}

export async function getSupplierCategoryLinksBySupplierIds({ supplier_ids }) {
    if (!supplier_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SUPPLIER_CATEGORY_LINKS.supplier_id,
                SUPPLIER_CATEGORY_LINKS.category_id,
                SUPPLIER_CATEGORIES.name AS category_name
            FROM SUPPLIER_CATEGORY_LINKS
            INNER JOIN SUPPLIER_CATEGORIES
                ON SUPPLIER_CATEGORIES.id = SUPPLIER_CATEGORY_LINKS.category_id
            WHERE SUPPLIER_CATEGORY_LINKS.supplier_id IN ${sql(supplier_ids)}
            ORDER BY SUPPLIER_CATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierCategoryLinksBySupplierIds: ${error}`);
            return [];
        });
}
