import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createSupplierCategory({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SUPPLIER_CATEGORIES ${sql({ name }, "name")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createSupplierCategory: ${error}`);
        });
}

export async function updateSupplierCategoryById({ id, name }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE SUPPLIER_CATEGORIES
            SET name = ${name}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateSupplierCategoryById: ${error}`);
    });
}

export async function deleteSupplierCategoryById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM SUPPLIER_CATEGORIES WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteSupplierCategoryById: ${error}`);
        },
    );
}

export async function getSupplierCategoryById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM SUPPLIER_CATEGORIES WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getSupplierCategoryById: ${error}`);
            return null;
        });
}

export async function getSupplierCategoryByName({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM SUPPLIER_CATEGORIES
            WHERE name = ${name}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getSupplierCategoryByName: ${error}`);
            return null;
        });
}

export async function getAllSupplierCategories() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM SUPPLIER_CATEGORIES
            ORDER BY name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllSupplierCategories: ${error}`);
            return [];
        });
}

export async function countSupplierCategoryLinksByCategoryId({ category_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT COUNT(*) AS count
            FROM SUPPLIER_CATEGORY_LINKS
            WHERE category_id = ${category_id}
        `,
    )
        .then((result) => Number(result?.[0]?.count ?? 0))
        .catch((error) => {
            logger.error(`countSupplierCategoryLinksByCategoryId: ${error}`);
            return 0;
        });
}
