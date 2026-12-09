import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createSupplierPhone({ supplier_id, phone, is_whatsapp = false }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SUPPLIER_PHONES ${sql(
                {
                    supplier_id,
                    phone,
                    is_whatsapp: !!is_whatsapp,
                },
                "supplier_id",
                "phone",
                "is_whatsapp",
            )}
        `,
    ).catch((error) => {
        logger.error(`createSupplierPhone: ${error}`);
    });
}

export async function getSupplierPhonesBySupplierId({ supplier_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, supplier_id, phone, is_whatsapp, created_on
            FROM SUPPLIER_PHONES
            WHERE supplier_id = ${supplier_id}
            ORDER BY id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierPhonesBySupplierId: ${error}`);
            return [];
        });
}

export async function getSupplierPhonesBySupplierIds({ supplier_ids }) {
    if (!supplier_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, supplier_id, phone, is_whatsapp, created_on
            FROM SUPPLIER_PHONES
            WHERE supplier_id IN ${sql(supplier_ids)}
            ORDER BY id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getSupplierPhonesBySupplierIds: ${error}`);
            return [];
        });
}

export async function deleteSupplierPhonesBySupplierId({ supplier_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM SUPPLIER_PHONES
            WHERE supplier_id = ${supplier_id}
        `,
    ).catch((error) => {
        logger.error(`deleteSupplierPhonesBySupplierId: ${error}`);
    });
}
