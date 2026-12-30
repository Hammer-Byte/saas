import { logger } from "@hammerbyte/utils";
import { getIstDateTime } from "../libs/date.js";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemTenderScanRun({
    keyword_count = 0,
    created_by = null,
    scan_type = "date_range",
    date_start = null,
    date_end = null,
    queued = false,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_SCAN_RUNS ${sql(
                {
                    keyword_count,
                    created_by,
                    scan_type: String(scan_type || "date_range"),
                    date_start: date_start || null,
                    date_end: date_end || null,
                    // Written from the app (IST), never the DB default: the pool's connections do not
                    // all share one time zone, which made started_on and NOW() disagree by hours.
                    // A queued scan has not started: the runner sets started_on when it really begins.
                    started_on: queued ? null : getIstDateTime(),
                },
                "keyword_count",
                "created_by",
                "scan_type",
                "date_start",
                "date_end",
                "started_on",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderScanRun: ${error}`);
        });
}

/** Who actually pressed Scan (or "auto" for the timer); the run itself is recorded under the "run as" user. */
export async function createGemTenderScanRunTrigger({ run_id, triggered_by = null, source = "manual" }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_SCAN_RUN_TRIGGERS ${sql(
                { run_id, triggered_by, source },
                "run_id",
                "triggered_by",
                "source",
            )}
        `,
    ).catch((error) => {
        logger.error(`createGemTenderScanRunTrigger: ${error}`);
    });
}

export async function updateGemTenderScanRunById({
    id,
    status = undefined,
    tender_count = undefined,
    error_message = undefined,
    finished_on = undefined,
    keyword_count = undefined,
    started_on = undefined,
}) {
    const existingRun = await getGemTenderScanRunById({ id });
    if (!existingRun) {
        return;
    }

    const next = {
        status: status !== undefined ? status : existingRun.status,
        keyword_count:
            keyword_count !== undefined ? keyword_count : existingRun.keyword_count,
        tender_count:
            tender_count !== undefined ? tender_count : existingRun.tender_count,
        error_message:
            error_message !== undefined ? error_message : existingRun.error_message,
        finished_on:
            finished_on !== undefined ? finished_on : existingRun.finished_on,
    };

    // started_on: kept as is, set when given; a scan stopped while queued starts and ends at the same moment.
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUNS
            SET
                status = ${next.status},
                keyword_count = ${next.keyword_count},
                tender_count = ${next.tender_count},
                error_message = ${next.error_message},
                finished_on = ${next.finished_on},
                started_on = COALESCE(${started_on ?? null}, started_on, ${finished_on ?? null})
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanRunById: ${error}`);
    });
}

/** Retry: the same run goes back to the queue, as if it was just created. */
export async function resetGemTenderScanRunById({ id }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUNS
            SET status = 'queued', tender_count = 0, error_message = NULL, started_on = NULL, finished_on = NULL
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`resetGemTenderScanRunById: ${error}`);
    });
}

/** A queued, running or stopping scan already exists for this keyword and exact date range (YYYY-MM-DD). */
export async function hasActiveGemKeywordScanRun({ keyword, start, end }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT RUNS.id
            FROM GEM_TENDER_SCAN_RUNS AS RUNS
            INNER JOIN GEM_TENDER_SCAN_RUN_ITEMS AS ITEMS ON ITEMS.run_id = RUNS.id
            WHERE RUNS.scan_type = 'date_range'
              AND RUNS.status IN ('queued', 'running', 'stopping')
              AND RUNS.date_start = ${start}
              AND RUNS.date_end = ${end}
              AND LOWER(TRIM(ITEMS.label)) = ${String(keyword || "").trim().toLowerCase()}
            LIMIT 1
        `,
    )
        .then((result) => Array.from(result ?? []).length > 0)
        .catch((error) => {
            logger.error(`hasActiveGemKeywordScanRun: ${error}`);
            return false;
        });
}

export async function hasActiveDateRangeGemScanRun() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id FROM GEM_TENDER_SCAN_RUNS
            WHERE scan_type = 'date_range'
              AND status IN ('queued', 'running', 'stopping')
            LIMIT 1
        `,
    )
        .then((result) => Array.from(result ?? []).length > 0)
        .catch((error) => {
            logger.error(`hasActiveDateRangeGemScanRun: ${error}`);
            return false;
        });
}

/**
 * An agent takes the oldest queued GeM scan. The UPDATE only succeeds while the run is still queued, so two
 * agents never get the same one. Returns the run id, or null when nothing is waiting.
 */
export async function claimNextQueuedGemTenderScanRun() {
    for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = await executeSQLQuery(
            (sql) => sql`
                SELECT id FROM GEM_TENDER_SCAN_RUNS
                WHERE status = 'queued' AND scan_type = 'date_range'
                ORDER BY id ASC
                LIMIT 1
            `,
        )
            .then((result) => (result.length ? Number(result[0].id) : null))
            .catch((error) => {
                logger.error(`claimNextQueuedGemTenderScanRun: ${error}`);
                return null;
            });
        if (!candidate) return null;
        const claimed = await executeSQLQuery(
            (sql) => sql`
                UPDATE GEM_TENDER_SCAN_RUNS
                SET status = 'running', started_on = ${getIstDateTime()}
                WHERE id = ${candidate} AND status = 'queued'
            `,
        )
            .then((result) => Number(result?.affectedRows ?? result?.changes ?? 0) > 0)
            .catch((error) => {
                logger.error(`claimNextQueuedGemTenderScanRun: ${error}`);
                return false;
            });
        if (claimed) return candidate;
    }
    return null;
}

export async function getGemTenderScanRunById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_SCAN_RUNS.*,
                USERS.full_name AS created_by_name,
                USERS.email AS created_by_email,
                USERS.personal_email AS created_by_personal_email,
                TRIGGERS.source AS trigger_source,
                TRIGGER_USERS.full_name AS triggered_by_name,
                TRIGGER_USERS.email AS triggered_by_email,
                AGENT_RUNS.total AS agent_total,
                AGENT_RUNS.processed AS agent_processed,
                AGENT_RUNS.agent_user_id,
                TIMESTAMPDIFF(
                    SECOND,
                    GEM_TENDER_SCAN_RUNS.started_on,
                    COALESCE(GEM_TENDER_SCAN_RUNS.finished_on, ${getIstDateTime()})
                ) AS duration_seconds
            FROM GEM_TENDER_SCAN_RUNS
            LEFT JOIN USERS ON USERS.id = GEM_TENDER_SCAN_RUNS.created_by
            LEFT JOIN GEM_TENDER_SCAN_RUN_TRIGGERS AS TRIGGERS ON TRIGGERS.run_id = GEM_TENDER_SCAN_RUNS.id
            LEFT JOIN USERS AS TRIGGER_USERS ON TRIGGER_USERS.id = TRIGGERS.triggered_by
            LEFT JOIN GEM_TENDER_SCAN_AGENT_RUNS AS AGENT_RUNS ON AGENT_RUNS.run_id = GEM_TENDER_SCAN_RUNS.id
            WHERE GEM_TENDER_SCAN_RUNS.id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderScanRunById: ${error}`);
            return null;
        });
}

/**
 * Runs started between `from` and `to` (inclusive, YYYY-MM-DD, IST).
 * Unfinished runs and `includeIds` are always returned so a live scan never disappears from the list.
 */
export async function getAllGemTenderScanRuns({ from, to, includeIds = [] } = {}) {
    const ids = includeIds.length ? includeIds : [0];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_SCAN_RUNS.*,
                USERS.full_name AS created_by_name,
                USERS.email AS created_by_email,
                ITEMS.item_total,
                ITEMS.keyword,
                ITEMS.item_failed,
                ITEMS.skipped_existing_total,
                ITEMS.skipped_ra_total,
                ITEMS.failed_total,
                TRIGGERS.source AS trigger_source,
                TRIGGER_USERS.full_name AS triggered_by_name,
                TRIGGER_USERS.email AS triggered_by_email,
                AGENT_RUNS.total AS agent_total,
                AGENT_RUNS.processed AS agent_processed,
                TIMESTAMPDIFF(
                    SECOND,
                    GEM_TENDER_SCAN_RUNS.started_on,
                    COALESCE(GEM_TENDER_SCAN_RUNS.finished_on, ${getIstDateTime()})
                ) AS duration_seconds
            FROM GEM_TENDER_SCAN_RUNS
            LEFT JOIN USERS ON USERS.id = GEM_TENDER_SCAN_RUNS.created_by
            LEFT JOIN GEM_TENDER_SCAN_RUN_TRIGGERS AS TRIGGERS ON TRIGGERS.run_id = GEM_TENDER_SCAN_RUNS.id
            LEFT JOIN USERS AS TRIGGER_USERS ON TRIGGER_USERS.id = TRIGGERS.triggered_by
            LEFT JOIN GEM_TENDER_SCAN_AGENT_RUNS AS AGENT_RUNS ON AGENT_RUNS.run_id = GEM_TENDER_SCAN_RUNS.id
            LEFT JOIN (
                SELECT
                    run_id,
                    COUNT(*) AS item_total,
                    MIN(label) AS keyword,
                    SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS item_failed,
                    SUM(skipped_existing_count) AS skipped_existing_total,
                    SUM(skipped_ra_count) AS skipped_ra_total,
                    SUM(failed_count) AS failed_total
                FROM GEM_TENDER_SCAN_RUN_ITEMS
                GROUP BY run_id
            ) AS ITEMS ON ITEMS.run_id = GEM_TENDER_SCAN_RUNS.id
            WHERE GEM_TENDER_SCAN_RUNS.scan_type <> 'ai_analysis'
            AND (
                (
                    DATE(GEM_TENDER_SCAN_RUNS.started_on) >= ${from}
                    AND DATE(GEM_TENDER_SCAN_RUNS.started_on) <= ${to}
                )
                OR GEM_TENDER_SCAN_RUNS.status IN ('queued', 'running', 'stopping')
                OR GEM_TENDER_SCAN_RUNS.id IN ${sql(ids)}
            )
            ORDER BY GEM_TENDER_SCAN_RUNS.id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderScanRuns: ${error}`);
            return [];
        });
}
