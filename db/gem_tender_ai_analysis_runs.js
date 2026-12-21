import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

const TEXT_COLUMN_SAFE_CHARS = 60000;

/** The prompt itself is sent in full; only this log copy must fit a TEXT column. */
function fitTextColumn(value) {
    const text = String(value);
    if (text.length <= TEXT_COLUMN_SAFE_CHARS) return text;
    return `${text.slice(0, TEXT_COLUMN_SAFE_CHARS)}\n\n[log copy cut here: the full ${text.length.toLocaleString()} character prompt was sent to the AI]`;
}

export async function createGemTenderAiAnalysisRun({
    tender_id,
    ai_rule_id,
    model,
    platform = null,
    status = null,
    description = null,
    action = null,
    system_prompt = null,
    user_prompt = null,
    raw_response = null,
    input_tokens = null,
    output_tokens = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_AI_ANALYSIS_RUNS ${sql(
                {
                    tender_id,
                    ai_rule_id,
                    model: String(model || "").slice(0, 64),
                    platform: platform ? String(platform).slice(0, 32) : null,
                    status: status ? String(status).slice(0, 128) : null,
                    description: description ? String(description) : null,
                    action: action ? String(action).slice(0, 32) : null,
                    system_prompt: system_prompt ? String(system_prompt) : null,
                    user_prompt: user_prompt ? fitTextColumn(user_prompt) : null,
                    raw_response: raw_response ? String(raw_response) : null,
                    input_tokens: input_tokens != null ? Number(input_tokens) : null,
                    output_tokens: output_tokens != null ? Number(output_tokens) : null,
                },
                "tender_id", "ai_rule_id", "model", "platform", "status", "description",
                "action", "system_prompt", "user_prompt", "raw_response",
                "input_tokens", "output_tokens",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderAiAnalysisRun: ${error}`);
        });
}

export async function getAllGemTenderAiAnalysisRunsByTenderId({ tender_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_TENDER_AI_ANALYSIS_RUNS
            WHERE tender_id = ${tender_id}
            ORDER BY analyzed_on DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderAiAnalysisRunsByTenderId: ${error}`);
            return [];
        });
}
