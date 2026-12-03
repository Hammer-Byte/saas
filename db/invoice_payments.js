import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";
import { toDbDateTime } from "../libs/date.js";

export async function createInvoicePayment({
    customer_invoice_id,
    amount,
    note = null,
    created_on = new Date(),
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO INVOICE_PAYMENTS ${sql(
                {
                    customer_invoice_id,
                    amount,
                    note,
                    created_on: toDbDateTime(created_on),
                },
                "customer_invoice_id",
                "amount",
                "note",
                "created_on",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createInvoicePayment: ${error}`);
        });
}

export async function updateInvoicePaymentById({
    id,
    amount,
    note = null,
    created_on = new Date(),
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE INVOICE_PAYMENTS
            SET
                amount = ${amount},
                note = ${note},
                created_on = ${toDbDateTime(created_on)}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateInvoicePaymentById: ${error}`);
    });
}

export async function deleteInvoicePaymentById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM INVOICE_PAYMENTS WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteInvoicePaymentById: ${error}`);
        },
    );
}

export async function getInvoicePaymentById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM INVOICE_PAYMENTS
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getInvoicePaymentById: ${error}`);
            return null;
        });
}

export async function getInvoicePaymentsByCustomerInvoiceId({ customer_invoice_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM INVOICE_PAYMENTS
            WHERE customer_invoice_id = ${customer_invoice_id}
            ORDER BY created_on ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getInvoicePaymentsByCustomerInvoiceId: ${error}`);
            return [];
        });
}

export async function getInvoicePaymentsTotalByCustomerInvoiceId({ customer_invoice_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT COALESCE(SUM(amount + gst), 0) AS total
            FROM INVOICE_PAYMENTS
            WHERE customer_invoice_id = ${customer_invoice_id}
        `,
    )
        .then((result) => Number(result?.[0]?.total ?? 0))
        .catch((error) => {
            logger.error(`getInvoicePaymentsTotalByCustomerInvoiceId: ${error}`);
            return 0;
        });
}

export async function getInvoicePaymentsByCreatedOnRange({ start, end }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                INVOICE_PAYMENTS.*,
                CUSTOMER_INVOICES.hbt_sequence,
                CUSTOMER_INVOICES.project_id,
                CUSTOMERS.full_name AS customer_name,
                CUSTOMERS.company AS customer_company,
                CUSTOMER_PROJECTS.title AS project_title
            FROM INVOICE_PAYMENTS
            INNER JOIN CUSTOMER_INVOICES
                ON CUSTOMER_INVOICES.id = INVOICE_PAYMENTS.customer_invoice_id
            INNER JOIN CUSTOMERS
                ON CUSTOMERS.id = CUSTOMER_INVOICES.customer_id
            INNER JOIN CUSTOMER_PROJECTS
                ON CUSTOMER_PROJECTS.id = CUSTOMER_INVOICES.project_id
            WHERE DATE(INVOICE_PAYMENTS.created_on) >= ${start}
              AND DATE(INVOICE_PAYMENTS.created_on) <= ${end}
            ORDER BY INVOICE_PAYMENTS.created_on DESC, INVOICE_PAYMENTS.id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getInvoicePaymentsByCreatedOnRange: ${error}`);
            return [];
        });
}
