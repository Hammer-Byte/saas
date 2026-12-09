import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createSupplierSubcategory({ category_id, name }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SUPPLIER_SUBCATEGORIES ${sql(
                { category_id, name },
                "category_id",
                "name",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createSupplierSubcategory: ${error}`);
        });
}

export async function updateSupplierSubcategoryById({ id, category_id, name }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE SUPPLIER_SUBCATEGORIES
            SET
                category_id = ${category_id},
                name = ${name}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateSupplierSubcategoryById: ${error}`);
    });
}

export async function deleteSupplierSubcategoryById({ id }) {
    await executeSQLQuery(
        (sql) => sql`DELETE FROM SUPPLIER_SUBCATEGORIES WHERE id = ${id}`,
    ).catch((error) => {
        logger.error(`deleteSupplierSubcategoryById: ${error}`);
    });
}

export async function getSupplierSubcategoryById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SUPPLIER_SUBCATEGORIES.*,
                SUPPLIER_CATEGORIES.name AS category_name
            FROM SUPPLIER_SUBCATEGORIES
            INNER JOIN SUPPLIER_CATEGORIES
                ON SUPPLIER_CATEGORIES.id = SUPPLIER_SUBCATEGORIES.category_id
            WHERE SUPPLIER_SUBCATEGORIES.id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getSupplierSubcategoryById: ${error}`);
            return null;
        });
}

export async function getSupplierSubcategoryByCategoryIdAndName({ category_id, name }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM SUPPLIER_SUBCATEGORIES
            WHERE category_id = ${category_id}
              AND name = ${name}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getSupplierSubcategoryByCategoryIdAndName: ${error}`);
            return null;
        });
}

export async function getAllSupplierSubcategories() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SUPPLIER_SUBCATEGORIES.*,
                SUPPLIER_CATEGORIES.name AS category_name
            FROM SUPPLIER_SUBCATEGORIES
            INNER JOIN SUPPLIER_CATEGORIES
                ON SUPPLIER_CATEGORIES.id = SUPPLIER_SUBCATEGORIES.category_id
            ORDER BY SUPPLIER_CATEGORIES.name ASC, SUPPLIER_SUBCATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllSupplierSubcategories: ${error}`);
            return [];
        });
}

export async function getSupplierSubcategoriesByCategoryId({ category_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM SUPPLIER_SUBCATEGORIES
            WHERE category_id = ${category_id}
            ORDER BY name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierSubcategoriesByCategoryId: ${error}`);
            return [];
        });
}

export async function getSupplierSubcategoriesByIds({ ids }) {
    if (!ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM SUPPLIER_SUBCATEGORIES
            WHERE id IN ${sql(ids)}
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierSubcategoriesByIds: ${error}`);
            return [];
        });
}

export async function countSupplierSubcategoryLinksBySubcategoryId({ subcategory_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT COUNT(*) AS count
            FROM SUPPLIER_SUBCATEGORY_LINKS
            WHERE subcategory_id = ${subcategory_id}
        `,
    )
        .then((result) => Number(result?.[0]?.count ?? 0))
        .catch((error) => {
            logger.error(`countSupplierSubcategoryLinksBySubcategoryId: ${error}`);
            return 0;
        });
}
