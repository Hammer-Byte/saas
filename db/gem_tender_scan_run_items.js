import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemTenderScanRunItem({
    run_id,
    position = 0,
    item_type = "keyword",
    label,
    search_mode = null,
    started_on = null,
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
                    status: "running",
                    started_on,
                },
                "run_id",
                "position",
                "item_type",
                "label",
                "search_mode",
                "status",
                "started_on",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderScanRunItem: ${error}`);
            return null;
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
    out_of_scope_count = 0,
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
                out_of_scope_count = ${out_of_scope_count},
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
