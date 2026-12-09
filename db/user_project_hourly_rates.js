import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getUserProjectHourlyRatesByUserId({ user_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                USER_PROJECT_HOURLY_RATES.id,
                USER_PROJECT_HOURLY_RATES.user_id,
                USER_PROJECT_HOURLY_RATES.project_id,
                USER_PROJECT_HOURLY_RATES.hourly_rate,
                USER_PROJECT_HOURLY_RATES.created_on,
                USER_PROJECT_HOURLY_RATES.updated_at,
                CUSTOMER_PROJECTS.title AS project_title,
                CUSTOMERS.full_name AS customer_name
            FROM USER_PROJECT_HOURLY_RATES
            INNER JOIN CUSTOMER_PROJECTS
                ON CUSTOMER_PROJECTS.id = USER_PROJECT_HOURLY_RATES.project_id
            LEFT JOIN CUSTOMERS ON CUSTOMERS.id = CUSTOMER_PROJECTS.customer_id
            WHERE USER_PROJECT_HOURLY_RATES.user_id = ${user_id}
            ORDER BY CUSTOMER_PROJECTS.title ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getUserProjectHourlyRatesByUserId: ${error}`);
            return [];
        });
}

export async function getUserProjectHourlyRate({ user_id, project_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM USER_PROJECT_HOURLY_RATES
            WHERE user_id = ${user_id}
              AND project_id = ${project_id}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserProjectHourlyRate: ${error}`);
            return null;
        });
}

export async function upsertUserProjectHourlyRate({
    user_id,
    project_id,
    hourly_rate,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO USER_PROJECT_HOURLY_RATES ${sql(
                { user_id, project_id, hourly_rate },
                "user_id",
                "project_id",
                "hourly_rate",
            )}
            ON DUPLICATE KEY UPDATE
                hourly_rate = ${hourly_rate}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`upsertUserProjectHourlyRate: ${error}`);
        });
}

export async function deleteUserProjectHourlyRate({ user_id, project_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM USER_PROJECT_HOURLY_RATES
            WHERE user_id = ${user_id}
              AND project_id = ${project_id}
        `,
    ).catch((error) => {
        logger.error(`deleteUserProjectHourlyRate: ${error}`);
    });
}
