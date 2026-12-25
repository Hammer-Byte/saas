import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

/** Records that a scan's search keyword found a tender (once per scan, keyword and category). */
export async function createGemTenderScanFinds({
    gem_tender_id,
    scan_run_id = null,
    keyword,
    category_ids = [],
    is_new = false,
}) {
    const tenderId = Number(gem_tender_id);
    const word = String(keyword || "").trim().slice(0, 255);
    if (!(tenderId >= 1) || !word) return;
    const runId = Number(scan_run_id) >= 1 ? Number(scan_run_id) : null;
    const categories = category_ids.length ? category_ids.map(Number) : [null];
    for (const categoryId of categories) {
        await executeSQLQuery(
            (sql) => sql`
                INSERT IGNORE INTO GEM_TENDER_SCAN_FINDS
                    (gem_tender_id, scan_run_id, tender_category_id, keyword, is_new)
                VALUES (${tenderId}, ${runId}, ${categoryId >= 1 ? categoryId : null}, ${word}, ${!!is_new})
            `,
        ).catch((error) => {
            logger.error(`createGemTenderScanFinds: ${error}`);
        });
    }
}

export async function getAllGemTenderScanFindsByTenderId({ gem_tender_id }) {
    const tenderId = Number(gem_tender_id);
    if (!(tenderId >= 1)) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_SCAN_FINDS.scan_run_id,
                GEM_TENDER_SCAN_FINDS.keyword,
                GEM_TENDER_SCAN_FINDS.is_new,
                GEM_TENDER_SCAN_FINDS.created_on,
                GEM_TENDER_CATEGORIES.name AS category_name
            FROM GEM_TENDER_SCAN_FINDS
            LEFT JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDER_SCAN_FINDS.tender_category_id
            WHERE GEM_TENDER_SCAN_FINDS.gem_tender_id = ${tenderId}
            ORDER BY GEM_TENDER_SCAN_FINDS.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderScanFindsByTenderId: ${error}`);
            return [];
        });
}
