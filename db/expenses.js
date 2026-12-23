import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";
import { toDbDate } from "../libs/date.js";

export async function createExpense({
    title,
    description = null,
    amount,
    expense_date,
    loaned = false,
    non_gst_purchase = false,
    media_id = null,
}) {
    const expenseDateValue = toDbDate(expense_date);
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO EXPENSES ${sql(
                {
                    title,
                    description,
                    amount,
                    expense_date: expenseDateValue,
                    loaned: Boolean(loaned),
                    non_gst_purchase: Boolean(non_gst_purchase),
                    media_id: media_id || null,
                },
                "title",
                "description",
                "amount",
                "expense_date",
                "loaned",
                "non_gst_purchase",
                "media_id",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createExpense: ${error}`);
        });
}

export async function updateExpenseById({
    id,
    title,
    description = null,
    amount,
    expense_date,
    loaned,
    non_gst_purchase,
    media_id,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE EXPENSES
            SET
                title = ${title},
                description = ${description},
                amount = ${amount},
                expense_date = ${toDbDate(expense_date)},
                loaned = ${Boolean(loaned)},
                non_gst_purchase = ${Boolean(non_gst_purchase)},
                media_id = ${media_id || null}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateExpenseById: ${error}`);
    });
}

export async function deleteExpenseById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM EXPENSES WHERE id = ${id}`).catch((error) => {
        logger.error(`deleteExpenseById: ${error}`);
    });
}

export async function getExpenseById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                EXPENSES.*,
                MEDIA.name AS media_name,
                EXPENSE_PROJECTS.project_id AS project_id,
                CUSTOMER_PROJECTS.title AS project_title
            FROM EXPENSES
            LEFT JOIN MEDIA ON MEDIA.id = EXPENSES.media_id
            LEFT JOIN EXPENSE_PROJECTS ON EXPENSE_PROJECTS.expense_id = EXPENSES.id
            LEFT JOIN CUSTOMER_PROJECTS ON CUSTOMER_PROJECTS.id = EXPENSE_PROJECTS.project_id
            WHERE EXPENSES.id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getExpenseById: ${error}`);
            return null;
        });
}

export async function getExpenseByMediaId({ media_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM EXPENSES
            WHERE media_id = ${media_id}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getExpenseByMediaId: ${error}`);
            return null;
        });
}

export async function getExpensesByDateRange({ start, end }) {
    logger.info(`Getting Expenses From ${start} To ${end}`);
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                EXPENSES.*,
                MEDIA.name AS media_name,
                EXPENSE_PROJECTS.project_id AS project_id,
                CUSTOMER_PROJECTS.title AS project_title
            FROM EXPENSES
            LEFT JOIN MEDIA ON MEDIA.id = EXPENSES.media_id
            LEFT JOIN EXPENSE_PROJECTS ON EXPENSE_PROJECTS.expense_id = EXPENSES.id
            LEFT JOIN CUSTOMER_PROJECTS ON CUSTOMER_PROJECTS.id = EXPENSE_PROJECTS.project_id
            WHERE EXPENSES.expense_date >= ${toDbDate(start)} AND EXPENSES.expense_date <= ${toDbDate(end)}
            ORDER BY EXPENSES.expense_date DESC, EXPENSES.id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getExpensesByDateRange: ${error}`);
            return [];
        });
}

export async function getExpensesByCreatedOnRange({ start, end }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                EXPENSES.*,
                MEDIA.name AS media_name,
                EXPENSE_PROJECTS.project_id AS project_id,
                CUSTOMER_PROJECTS.title AS project_title
            FROM EXPENSES
            LEFT JOIN MEDIA ON MEDIA.id = EXPENSES.media_id
            LEFT JOIN EXPENSE_PROJECTS ON EXPENSE_PROJECTS.expense_id = EXPENSES.id
            LEFT JOIN CUSTOMER_PROJECTS ON CUSTOMER_PROJECTS.id = EXPENSE_PROJECTS.project_id
            WHERE DATE(EXPENSES.created_on) >= ${toDbDate(start)} AND DATE(EXPENSES.created_on) <= ${toDbDate(end)}
            ORDER BY EXPENSES.created_on DESC, EXPENSES.id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getExpensesByCreatedOnRange: ${error}`);
            return [];
        });
}

export async function setExpenseProjectById({ expense_id, project_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO EXPENSE_PROJECTS (expense_id, project_id)
            VALUES (${expense_id}, ${project_id})
            ON DUPLICATE KEY UPDATE project_id = VALUES(project_id)
        `,
    ).catch((error) => {
        logger.error(`setExpenseProjectById: ${error}`);
    });
}

export async function deleteExpenseProjectById({ expense_id }) {
    await executeSQLQuery(
        (sql) => sql`DELETE FROM EXPENSE_PROJECTS WHERE expense_id = ${expense_id}`,
    ).catch((error) => {
        logger.error(`deleteExpenseProjectById: ${error}`);
    });
}

export async function getExpensesByProjectId({ project_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                EXPENSES.*,
                MEDIA.name AS media_name,
                EXPENSE_PROJECTS.project_id AS project_id
            FROM EXPENSE_PROJECTS
            INNER JOIN EXPENSES ON EXPENSES.id = EXPENSE_PROJECTS.expense_id
            LEFT JOIN MEDIA ON MEDIA.id = EXPENSES.media_id
            WHERE EXPENSE_PROJECTS.project_id = ${project_id}
            ORDER BY EXPENSES.expense_date DESC, EXPENSES.id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getExpensesByProjectId: ${error}`);
            return [];
        });
}
