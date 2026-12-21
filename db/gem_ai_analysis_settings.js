import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export const GEM_AI_ANALYSIS_SETTINGS_ID = 1;

export const GEM_AI_ANALYSIS_DEFAULTS = {
    enabled: 1,
    apply_action: 0,
    batch_size: 10,
    ends_from_days: 0,
    ends_within_days: 15,
};

export async function getGemAiAnalysisSetting() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_AI_ANALYSIS_SETTINGS.*,
                COALESCE(GEM_AI_ANALYSIS_ACTION_SETTINGS.apply_action, 0) AS apply_action,
                GEM_AI_ANALYSIS_PROMPTS.prompt_template AS prompt_template
            FROM GEM_AI_ANALYSIS_SETTINGS
            LEFT JOIN GEM_AI_ANALYSIS_ACTION_SETTINGS
                ON GEM_AI_ANALYSIS_ACTION_SETTINGS.id = GEM_AI_ANALYSIS_SETTINGS.id
            LEFT JOIN GEM_AI_ANALYSIS_PROMPTS
                ON GEM_AI_ANALYSIS_PROMPTS.id = GEM_AI_ANALYSIS_SETTINGS.id
            WHERE GEM_AI_ANALYSIS_SETTINGS.id = ${GEM_AI_ANALYSIS_SETTINGS_ID}
        `,
    )
        .then((result) => (result.length ? result[0] : { ...GEM_AI_ANALYSIS_DEFAULTS }))
        .catch((error) => {
            logger.error(`getGemAiAnalysisSetting: ${error}`);
            return { ...GEM_AI_ANALYSIS_DEFAULTS };
        });
}

export async function updateGemAiAnalysisSettingById({
    id = GEM_AI_ANALYSIS_SETTINGS_ID,
    enabled,
    apply_action = false,
    batch_size,
    ends_from_days,
    ends_within_days,
    prompt_template,
    updated_by = null,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_AI_ANALYSIS_SETTINGS
            SET
                enabled = ${enabled ? 1 : 0},
                batch_size = ${batch_size},
                ends_from_days = ${ends_from_days},
                ends_within_days = ${ends_within_days},
                updated_by = ${updated_by != null && Number(updated_by) >= 1 ? Number(updated_by) : null}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemAiAnalysisSettingById: ${error}`);
    });
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_AI_ANALYSIS_ACTION_SETTINGS (id, apply_action)
            VALUES (${id}, ${apply_action ? 1 : 0})
            ON DUPLICATE KEY UPDATE apply_action = VALUES(apply_action)
        `,
    ).catch((error) => {
        logger.error(`updateGemAiAnalysisSettingById action: ${error}`);
    });
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_AI_ANALYSIS_PROMPTS (id, prompt_template, updated_by)
            VALUES (
                ${id},
                ${prompt_template},
                ${updated_by != null && Number(updated_by) >= 1 ? Number(updated_by) : null}
            )
            ON DUPLICATE KEY UPDATE
                prompt_template = VALUES(prompt_template),
                updated_by = VALUES(updated_by)
        `,
    ).catch((error) => {
        logger.error(`updateGemAiAnalysisSettingById prompt: ${error}`);
    });
}
