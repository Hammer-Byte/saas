import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export const GEM_SCAN_AUTO_SETTINGS_ID = 1;

export const GEM_SCAN_AUTO_DEFAULTS = {
    enabled: 1,
    interval_hours: 24,
    last_started_ms: null,
    updated_by: null,
};

export async function getGemScanAutoSetting() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT enabled, interval_hours, last_started_ms, updated_by
            FROM GEM_SCAN_AUTO_SETTINGS
            WHERE id = ${GEM_SCAN_AUTO_SETTINGS_ID}
        `,
    )
        .then((result) => (result.length ? result[0] : { ...GEM_SCAN_AUTO_DEFAULTS }))
        .catch((error) => {
            logger.error(`getGemScanAutoSetting: ${error}`);
            return { ...GEM_SCAN_AUTO_DEFAULTS };
        });
}

export async function updateGemScanAutoSettingById({
    id = GEM_SCAN_AUTO_SETTINGS_ID,
    enabled,
    interval_hours,
    updated_by,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_SCAN_AUTO_SETTINGS
            SET enabled = ${enabled ? 1 : 0}, interval_hours = ${interval_hours}, updated_by = ${updated_by}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemScanAutoSettingById: ${error}`);
    });
}

export async function updateGemScanAutoLastStartedById({ id = GEM_SCAN_AUTO_SETTINGS_ID, last_started_ms }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_SCAN_AUTO_SETTINGS SET last_started_ms = ${last_started_ms} WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemScanAutoLastStartedById: ${error}`);
    });
}
