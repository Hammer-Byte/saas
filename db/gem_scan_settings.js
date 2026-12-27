import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export const GEM_SCAN_SETTINGS_ID = 1;
export const GEM_SCAN_PARALLEL_DEFAULT = 3;
export const GEM_SCAN_PARALLEL_MAX = 10;

/** How many GeM scans (one browser each) may run at the same time. */
export async function getGemScanParallelBrowsers() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT parallel_browsers FROM GEM_SCAN_SETTINGS WHERE id = ${GEM_SCAN_SETTINGS_ID}
        `,
    )
        .then((result) => {
            const value = Number(result?.[0]?.parallel_browsers);
            return value >= 1 ? Math.min(value, GEM_SCAN_PARALLEL_MAX) : GEM_SCAN_PARALLEL_DEFAULT;
        })
        .catch((error) => {
            logger.error(`getGemScanParallelBrowsers: ${error}`);
            return GEM_SCAN_PARALLEL_DEFAULT;
        });
}

export async function updateGemScanSettingById({ id = GEM_SCAN_SETTINGS_ID, parallel_browsers, updated_by }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_SCAN_SETTINGS
            SET parallel_browsers = ${parallel_browsers}, updated_by = ${updated_by}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemScanSettingById: ${error}`);
    });
}
