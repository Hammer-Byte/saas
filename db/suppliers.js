import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createSupplier({ name = null, website = null, note = null }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SUPPLIERS ${sql({ name, website, note }, "name", "website", "note")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createSupplier: ${error}`);
        });
}

export async function updateSupplierById({ id, name = null, website = null, note = null }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE SUPPLIERS
            SET
                name = ${name},
                website = ${website},
                note = ${note}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateSupplierById: ${error}`);
    });
}

export async function deleteSupplierById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM SUPPLIERS WHERE id = ${id}`).catch((error) => {
        logger.error(`deleteSupplierById: ${error}`);
    });
}

export async function getSupplierById({ id }) {
    return await executeSQLQuery((sql) => sql`SELECT * FROM SUPPLIERS WHERE id = ${id}`)
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getSupplierById: ${error}`);
            return null;
        });
}

export async function getAllSuppliers() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM SUPPLIERS
            ORDER BY created_on DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllSuppliers: ${error}`);
            return [];
        });
}

export async function getSuppliersByIds({ ids }) {
    if (!ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM SUPPLIERS
            WHERE id IN ${sql(ids)}
            ORDER BY created_on DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSuppliersByIds: ${error}`);
            return [];
        });
}
