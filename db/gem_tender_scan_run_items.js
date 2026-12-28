import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemTenderScanRunItem({
    run_id,
    position = 0,
    item_type = "keyword",
    label,
    search_mode = null,
    started_on = null,
    status = "running",
    matched_category_text = null,
    details = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_SCAN_RUN_ITEMS ${sql(
                {
                    run_id,
                    position,
                    item_type: String(item_type || "keyword"),
                    label: String(label || "").slice(0, 255),
                    search_mode,
                    status: status === "pending" ? "pending" : "running",
                    started_on,
                    matched_category_text: matched_category_text ? String(matched_category_text).slice(0, 512) : null,
                    details,
                },
                "run_id",
                "position",
                "item_type",
                "label",
                "search_mode",
                "status",
                "started_on",
                "matched_category_text",
                "details",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderScanRunItem: ${error}`);
            return null;
        });
}

/** Retry: every search of the run goes back to "coming up next" with empty results. */
export async function resetGemTenderScanRunItemsByRunId({ run_id, details = null }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUN_ITEMS
            SET status = 'pending', outcome = NULL, total_records = 0, expected_pages = 0, pages_scanned = 0,
                ended_early = 0, cards_found = 0, inserted_count = 0, skipped_existing_count = 0,
                skipped_ra_count = 0, failed_count = 0, error_message = NULL, details = ${details},
                started_on = NULL, finished_on = NULL
            WHERE run_id = ${run_id}
        `,
    ).catch((error) => {
        logger.error(`resetGemTenderScanRunItemsByRunId: ${error}`);
    });
}

/** A queued search starts: pending -> running. */
export async function startGemTenderScanRunItemById({ id, started_on }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUN_ITEMS
            SET status = 'running', started_on = ${started_on}
            WHERE id = ${id} AND status = 'pending'
        `,
    ).catch((error) => {
        logger.error(`startGemTenderScanRunItemById: ${error}`);
    });
}

/** Live counts and details while a search is still running. Never touches a finished item. */
export async function updateGemTenderScanRunItemProgressById({
    id,
    total_records = 0,
    expected_pages = 0,
    pages_scanned = 0,
    cards_found = 0,
    inserted_count = 0,
    skipped_existing_count = 0,
    skipped_ra_count = 0,
    failed_count = 0,
    details = null,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUN_ITEMS
            SET
                total_records = ${total_records},
                expected_pages = ${expected_pages},
                pages_scanned = ${pages_scanned},
                cards_found = ${cards_found},
                inserted_count = ${inserted_count},
                skipped_existing_count = ${skipped_existing_count},
                skipped_ra_count = ${skipped_ra_count},
                failed_count = ${failed_count},
                details = ${details}
            WHERE id = ${id} AND status = 'running'
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanRunItemProgressById: ${error}`);
    });
}

/** The number of GeM records the agent found for the search (its "total"). */
export async function updateGemTenderScanRunItemTotalRecordsById({ id, total_records }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUN_ITEMS SET total_records = ${total_records} WHERE id = ${id} AND status = 'running'
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanRunItemTotalRecordsById: ${error}`);
    });
}

export async function finishGemTenderScanRunItem({
    id,
    item_type,
    matched_category_text = null,
    outcome,
    total_records = 0,
    expected_pages = 0,
    pages_scanned = 0,
    ended_early = false,
    cards_found = 0,
    inserted_count = 0,
    skipped_existing_count = 0,
    skipped_ra_count = 0,
    failed_count = 0,
    error_message = null,
    details = null,
    finished_on = null,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_RUN_ITEMS
            SET
                item_type = ${item_type},
                matched_category_text = ${matched_category_text ? String(matched_category_text).slice(0, 512) : null},
                status = 'finished',
                outcome = ${outcome},
                total_records = ${total_records},
                expected_pages = ${expected_pages},
                pages_scanned = ${pages_scanned},
                ended_early = ${!!ended_early},
                cards_found = ${cards_found},
                inserted_count = ${inserted_count},
                skipped_existing_count = ${skipped_existing_count},
                skipped_ra_count = ${skipped_ra_count},
                failed_count = ${failed_count},
                error_message = ${error_message},
                details = ${details},
                finished_on = ${finished_on}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`finishGemTenderScanRunItem: ${error}`);
    });
}

export async function getGemTenderScanRunItemsByRunId({ run_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_TENDER_SCAN_RUN_ITEMS
            WHERE run_id = ${run_id}
            ORDER BY position ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTenderScanRunItemsByRunId: ${error}`);
            return [];
        });
}

const NOT_RECORDED_MESSAGE = "Interrupted: the result of this search was not recorded";

/**
 * Close searches still marked "running" although their run is over (result failed to save, or the
 * server restarted). With `run_id` only that run is touched; without it every finished run is swept.
 */
export async function closeUnfinishedGemTenderScanRunItems({ run_id = null, finished_on }) {
    await executeSQLQuery((sql) =>
        run_id
            ? sql`
                UPDATE GEM_TENDER_SCAN_RUN_ITEMS
                SET status = 'finished',
                    outcome = 'failed',
                    error_message = ${NOT_RECORDED_MESSAGE},
                    finished_on = COALESCE(finished_on, ${finished_on})
                WHERE run_id = ${run_id} AND status = 'running'
            `
            : sql`
                UPDATE GEM_TENDER_SCAN_RUN_ITEMS AS ITEMS
                INNER JOIN GEM_TENDER_SCAN_RUNS AS RUNS ON RUNS.id = ITEMS.run_id
                SET ITEMS.status = 'finished',
                    ITEMS.outcome = 'failed',
                    ITEMS.error_message = ${NOT_RECORDED_MESSAGE},
                    ITEMS.finished_on = COALESCE(ITEMS.finished_on, ${finished_on})
                WHERE ITEMS.status = 'running'
                  AND RUNS.status NOT IN ('queued', 'running', 'stopping')
            `,
    ).catch((error) => {
        logger.error(`closeUnfinishedGemTenderScanRunItems: ${error}`);
    });
}
