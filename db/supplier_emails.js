import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createSupplierEmail({ supplier_id, email }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SUPPLIER_EMAILS ${sql({ supplier_id, email }, "supplier_id", "email")}
        `,
    ).catch((error) => {
        logger.error(`createSupplierEmail: ${error}`);
    });
}

export async function getSupplierEmailsBySupplierId({ supplier_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, supplier_id, email, created_on
            FROM SUPPLIER_EMAILS
            WHERE supplier_id = ${supplier_id}
            ORDER BY id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierEmailsBySupplierId: ${error}`);
            return [];
        });
}

export async function getSupplierEmailsBySupplierIds({ supplier_ids }) {
    if (!supplier_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, supplier_id, email, created_on
            FROM SUPPLIER_EMAILS
            WHERE supplier_id IN ${sql(supplier_ids)}
            ORDER BY id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierEmailsBySupplierIds: ${error}`);
            return [];
        });
}

export async function deleteSupplierEmailsBySupplierId({ supplier_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM SUPPLIER_EMAILS
            WHERE supplier_id = ${supplier_id}
        `,
    ).catch((error) => {
        logger.error(`deleteSupplierEmailsBySupplierId: ${error}`);
    });
}
