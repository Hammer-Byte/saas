import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export const GEM_CATEGORY_MATCH_SETTINGS_ID = 1;
export const GEM_CATEGORY_MATCH_DEFAULT_PERCENT = 25;

/** Minimum keyword match % a category needs; falls back to the default when unreadable. */
export async function getGemCategoryMatchMinPercent() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT min_percent FROM GEM_CATEGORY_MATCH_SETTINGS
            WHERE id = ${GEM_CATEGORY_MATCH_SETTINGS_ID}
        `,
    )
        .then((result) =>
            result.length ? Number(result[0].min_percent) : GEM_CATEGORY_MATCH_DEFAULT_PERCENT,
        )
        .catch((error) => {
            logger.error(`getGemCategoryMatchMinPercent: ${error}`);
            return GEM_CATEGORY_MATCH_DEFAULT_PERCENT;
        });
}

export async function updateGemCategoryMatchSettingById({
    id = GEM_CATEGORY_MATCH_SETTINGS_ID,
    min_percent,
    updated_by = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_CATEGORY_MATCH_SETTINGS
            SET min_percent = ${min_percent}, updated_by = ${updated_by}
            WHERE id = ${id}
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`updateGemCategoryMatchSettingById: ${error}`);
            return false;
        });
}
