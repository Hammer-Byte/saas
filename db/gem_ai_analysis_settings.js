import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export const GEM_AI_ANALYSIS_SETTINGS_ID = 1;

export const GEM_AI_ANALYSIS_DEFAULTS = {
    batch_size: 10,
    parallel_count: 5,
};

export async function getGemAiAnalysisSetting() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_AI_ANALYSIS_SETTINGS.*,
                GEM_AI_ANALYSIS_PROMPTS.prompt_template AS prompt_template,
                COALESCE(GEM_AI_ANALYSIS_PARALLEL_SETTINGS.parallel_count, 5) AS parallel_count
            FROM GEM_AI_ANALYSIS_SETTINGS
            LEFT JOIN GEM_AI_ANALYSIS_PARALLEL_SETTINGS
                ON GEM_AI_ANALYSIS_PARALLEL_SETTINGS.id = GEM_AI_ANALYSIS_SETTINGS.id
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
    batch_size,
    parallel_count = 5,
    prompt_template,
    updated_by = null,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_AI_ANALYSIS_SETTINGS
            SET
                batch_size = ${batch_size},
                updated_by = ${updated_by != null && Number(updated_by) >= 1 ? Number(updated_by) : null}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemAiAnalysisSettingById: ${error}`);
    });
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_AI_ANALYSIS_PARALLEL_SETTINGS (id, parallel_count)
            VALUES (${id}, ${parallel_count})
            ON DUPLICATE KEY UPDATE parallel_count = VALUES(parallel_count)
        `,
    ).catch((error) => {
        logger.error(`updateGemAiAnalysisSettingById parallel: ${error}`);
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
