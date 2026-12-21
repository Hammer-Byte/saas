import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getAiModuleSettingByModule({ module }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM AI_MODULE_SETTINGS
            WHERE module = ${module}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getAiModuleSettingByModule: ${error}`);
            return null;
        });
}

export async function upsertAiModuleSetting({ module, platform_slug, model, updated_by = null }) {
    const updatedBy = updated_by != null && Number(updated_by) >= 1 ? Number(updated_by) : null;
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO AI_MODULE_SETTINGS (module, platform_slug, model, updated_by)
            VALUES (${module}, ${platform_slug}, ${model}, ${updatedBy})
            ON DUPLICATE KEY UPDATE
                platform_slug = VALUES(platform_slug),
                model = VALUES(model),
                updated_by = VALUES(updated_by)
        `,
    ).catch((error) => {
        logger.error(`upsertAiModuleSetting: ${error}`);
    });
}
