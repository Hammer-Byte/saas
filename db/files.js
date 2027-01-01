import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createFile({ application_service_id, file }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO FILES ${sql({ application_service_id, file }, "application_service_id", "file")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createFile: ${error}`);
        });
}

export async function getAllFilesWithSizeZeroByApplicationServiceId({ application_service_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, application_service_id, file
            FROM FILES
            WHERE application_service_id = ${application_service_id}
                AND size = 0
            ORDER BY created_on ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllFilesWithSizeZeroByApplicationServiceId: ${error}`);
            return [];
        });
}

export async function updateFileSizeById({ id, size }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE FILES
            SET size = ${size}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateFileSizeById: ${error}`);
    });
}

export async function getAllFilesByApplicationServiceIdAndDateRange({
    application_service_id,
    start_date,
    end_date,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, application_service_id, file, size, created_on, deleted_on
            FROM FILES
            WHERE application_service_id = ${application_service_id}
                AND created_on < DATE_ADD(${end_date}, INTERVAL 1 DAY)
                AND (deleted_on IS NULL OR deleted_on >= ${start_date})
            ORDER BY created_on DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllFilesByApplicationServiceIdAndDateRange: ${error}`);
            return [];
        });
}

export async function getTotalFileSizeByApplicationServiceIdAndDateRange({
    application_service_id,
    start_date,
    end_date,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT COALESCE(SUM(size), 0) AS total_size
            FROM FILES
            WHERE application_service_id = ${application_service_id}
                AND created_on < DATE_ADD(${end_date}, INTERVAL 1 DAY)
                AND (deleted_on IS NULL OR deleted_on >= ${start_date})
        `,
    )
        .then((result) => Math.ceil(Number(result?.[0]?.total_size ?? 0)))
        .catch((error) => {
            logger.error(`getTotalFileSizeByApplicationServiceIdAndDateRange: ${error}`);
            return 0;
        });
}
