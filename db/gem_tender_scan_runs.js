import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemTenderScanRun({
    keyword_count = 0,
    created_by = null,
    scan_type = "advance_search",
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_SCAN_RUNS ${sql(
                {
                    keyword_count,
                    created_by,
                    scan_type: String(scan_type || "advance_search"),
                },
                "keyword_count",
                "created_by",
                "scan_type",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderScanRun: ${error}`);
        });
}

export async function updateGemTenderScanRunById({
    id,
    status = undefined,
    tender_count = undefined,
    error_message = undefined,
    finished_on = undefined,
}) {
    const existingRun = await getGemTenderScanRunById({ id });
    if (!existingRun) {
        return;
    }

    const next = {
        status: status !== undefined ? status : existingRun.status,
        tender_count:
            tender_count !== undefined ? tender_count : existingRun.tender_count,
        error_message:
            error_message !== undefined ? error_message : existingRun.error_message,
        finished_on:
            finished_on !== undefined ? finished_on : existingRun.finished_on,
    };

    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUNS
            SET
                status = ${next.status},
                tender_count = ${next.tender_count},
                error_message = ${next.error_message},
                finished_on = ${next.finished_on}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanRunById: ${error}`);
    });
}

export async function recoverStaleGemTenderScanRuns({ finished_on }) {
    const message = "Interrupted by server restart";
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUNS
            SET
                status = 'failed',
                error_message = ${message},
                finished_on = ${finished_on}
            WHERE status IN ('queued', 'running')
        `,
    ).catch((error) => {
        logger.error(`recoverStaleGemTenderScanRuns: ${error}`);
    });
}

export async function getGemTenderScanRunById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_SCAN_RUNS.*,
                USERS.full_name AS created_by_name,
                USERS.email AS created_by_email
            FROM GEM_TENDER_SCAN_RUNS
            LEFT JOIN USERS ON USERS.id = GEM_TENDER_SCAN_RUNS.created_by
            WHERE GEM_TENDER_SCAN_RUNS.id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderScanRunById: ${error}`);
            return null;
        });
}

export async function getAllGemTenderScanRuns() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_SCAN_RUNS.*,
                USERS.full_name AS created_by_name,
                USERS.email AS created_by_email,
                ITEMS.item_total,
                ITEMS.item_failed,
                ITEMS.skipped_existing_total,
                ITEMS.skipped_ra_total,
                ITEMS.failed_total
            FROM GEM_TENDER_SCAN_RUNS
            LEFT JOIN USERS ON USERS.id = GEM_TENDER_SCAN_RUNS.created_by
            LEFT JOIN (
                SELECT
                    run_id,
                    COUNT(*) AS item_total,
                    SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS item_failed,
                    SUM(skipped_existing_count) AS skipped_existing_total,
                    SUM(skipped_ra_count) AS skipped_ra_total,
                    SUM(failed_count) AS failed_total
                FROM GEM_TENDER_SCAN_RUN_ITEMS
                GROUP BY run_id
            ) AS ITEMS ON ITEMS.run_id = GEM_TENDER_SCAN_RUNS.id
            ORDER BY GEM_TENDER_SCAN_RUNS.id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderScanRuns: ${error}`);
            return [];
        });
}
