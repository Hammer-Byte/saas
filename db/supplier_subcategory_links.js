import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createSupplierSubcategoryLink({ supplier_id, subcategory_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SUPPLIER_SUBCATEGORY_LINKS ${sql(
                { supplier_id, subcategory_id },
                "supplier_id",
                "subcategory_id",
            )}
        `,
    ).catch((error) => {
        logger.error(`createSupplierSubcategoryLink: ${error}`);
    });
}

export async function deleteSupplierSubcategoryLinksBySupplierId({ supplier_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM SUPPLIER_SUBCATEGORY_LINKS
            WHERE supplier_id = ${supplier_id}
        `,
    ).catch((error) => {
        logger.error(`deleteSupplierSubcategoryLinksBySupplierId: ${error}`);
    });
}

export async function getSupplierSubcategoryLinksBySupplierId({ supplier_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SUPPLIER_SUBCATEGORY_LINKS.supplier_id,
                SUPPLIER_SUBCATEGORY_LINKS.subcategory_id,
                SUPPLIER_SUBCATEGORIES.name AS subcategory_name,
                SUPPLIER_SUBCATEGORIES.category_id,
                SUPPLIER_CATEGORIES.name AS category_name
            FROM SUPPLIER_SUBCATEGORY_LINKS
            INNER JOIN SUPPLIER_SUBCATEGORIES
                ON SUPPLIER_SUBCATEGORIES.id = SUPPLIER_SUBCATEGORY_LINKS.subcategory_id
            INNER JOIN SUPPLIER_CATEGORIES
                ON SUPPLIER_CATEGORIES.id = SUPPLIER_SUBCATEGORIES.category_id
            WHERE SUPPLIER_SUBCATEGORY_LINKS.supplier_id = ${supplier_id}
            ORDER BY SUPPLIER_CATEGORIES.name ASC, SUPPLIER_SUBCATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierSubcategoryLinksBySupplierId: ${error}`);
            return [];
        });
}

export async function getSupplierSubcategoryLinksBySupplierIds({ supplier_ids }) {
    if (!supplier_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SUPPLIER_SUBCATEGORY_LINKS.supplier_id,
                SUPPLIER_SUBCATEGORY_LINKS.subcategory_id,
                SUPPLIER_SUBCATEGORIES.name AS subcategory_name,
                SUPPLIER_SUBCATEGORIES.category_id,
                SUPPLIER_CATEGORIES.name AS category_name
            FROM SUPPLIER_SUBCATEGORY_LINKS
            INNER JOIN SUPPLIER_SUBCATEGORIES
                ON SUPPLIER_SUBCATEGORIES.id = SUPPLIER_SUBCATEGORY_LINKS.subcategory_id
            INNER JOIN SUPPLIER_CATEGORIES
                ON SUPPLIER_CATEGORIES.id = SUPPLIER_SUBCATEGORIES.category_id
            WHERE SUPPLIER_SUBCATEGORY_LINKS.supplier_id IN ${sql(supplier_ids)}
            ORDER BY SUPPLIER_CATEGORIES.name ASC, SUPPLIER_SUBCATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierSubcategoryLinksBySupplierIds: ${error}`);
            return [];
        });
}
