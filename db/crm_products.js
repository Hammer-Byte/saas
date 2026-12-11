import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createCrmProduct({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO CRM_PRODUCTS ${sql({ name }, "name")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createCrmProduct: ${error}`);
        });
}

export async function updateCrmProductById({ id, name, active }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE CRM_PRODUCTS
            SET
                name = ${name},
                active = ${!!active}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateCrmProductById: ${error}`);
    });
}

export async function getCrmProductById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM CRM_PRODUCTS WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmProductById: ${error}`);
            return null;
        });
}

export async function getCrmProductByName({ name }) {
    const normalized = String(name || "").trim().toLowerCase();
    if (!normalized) {
        return null;
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_PRODUCTS
            WHERE LOWER(name) = ${normalized}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmProductByName: ${error}`);
            return null;
        });
}

export async function getAllCrmProducts({ active_only = false } = {}) {
    if (active_only) {
        return await executeSQLQuery(
            (sql) => sql`
                SELECT *
                FROM CRM_PRODUCTS
                WHERE active = TRUE
                ORDER BY name ASC, id ASC
            `,
        )
            .then((result) => Array.from(result ?? []))
            .catch((error) => {
                logger.error(`getAllCrmProducts: ${error}`);
                return [];
            });
    }

    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_PRODUCTS
            ORDER BY active DESC, name ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllCrmProducts: ${error}`);
            return [];
        });
}
