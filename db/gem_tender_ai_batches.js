import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemTenderAiBatch({ run_id, model, settings_json = null }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_AI_BATCHES ${sql(
                { run_id, model: String(model || "").slice(0, 128), settings_json },
                "run_id",
                "model",
                "settings_json",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderAiBatch: ${error}`);
        });
}

export async function createGemTenderAiBatchItem({
    run_id,
    position = 0,
    gem_tender_row_id = null,
    tender_id,
    outcome,
    status = null,
    description = null,
    error_message = null,
    action = null,
    action_applied = false,
    input_tokens = null,
    output_tokens = null,
}) {
    const itemId = await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_AI_BATCH_ITEMS ${sql(
                {
                    run_id,
                    position,
                    gem_tender_row_id,
                    tender_id: String(tender_id || "").slice(0, 128),
                    outcome,
                    status: status ? String(status).slice(0, 128) : null,
                    description: description || null,
                    error_message: error_message ? String(error_message).slice(0, 2000) : null,
                },
                "run_id",
                "position",
                "gem_tender_row_id",
                "tender_id",
                "outcome",
                "status",
                "description",
                "error_message",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderAiBatchItem: ${error}`);
        });
    // The decision the AI made (and whether it was applied) powers the per-decision counts in History.
    if (itemId && action) {
        await executeSQLQuery(
            (sql) => sql`
                INSERT INTO GEM_TENDER_AI_BATCH_ITEM_DECISIONS (item_id, action, applied)
                VALUES (${itemId}, ${String(action).slice(0, 32)}, ${action_applied ? 1 : 0})
            `,
        ).catch((error) => {
            logger.error(`createGemTenderAiBatchItem decision: ${error}`);
        });
    }
    // Tokens used for this tender's request, shown under the Explanation in History.
    if (itemId && (input_tokens != null || output_tokens != null)) {
        await executeSQLQuery(
            (sql) => sql`
                INSERT INTO GEM_TENDER_AI_BATCH_ITEM_USAGE (item_id, input_tokens, output_tokens)
                VALUES (
                    ${itemId},
                    ${input_tokens != null ? Number(input_tokens) : null},
                    ${output_tokens != null ? Number(output_tokens) : null}
                )
            `,
        ).catch((error) => {
            logger.error(`createGemTenderAiBatchItem usage: ${error}`);
        });
    }
    return itemId;
}

export async function getGemTenderAiBatchByRunId({ run_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_TENDER_AI_BATCHES
            WHERE run_id = ${run_id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderAiBatchByRunId: ${error}`);
            return null;
        });
}

/** The AI batch started for an "Add tenders" search run (its settings carry scan_run_id). */
export async function getGemTenderAiBatchBySourceRunId({ source_run_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_TENDER_AI_BATCHES
            WHERE JSON_VALID(settings_json)
              AND JSON_EXTRACT(settings_json, '$.scan_run_id') = ${Number(source_run_id)}
            ORDER BY id DESC
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderAiBatchBySourceRunId: ${error}`);
            return null;
        });
}

export async function getGemTenderAiBatchItemsByRunId({ run_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_AI_BATCH_ITEMS.*,
                GEM_TENDER_AI_BATCH_ITEM_DECISIONS.action AS decision,
                GEM_TENDER_AI_BATCH_ITEM_DECISIONS.applied AS decision_applied,
                GEM_TENDER_AI_BATCH_ITEM_USAGE.input_tokens AS input_tokens,
                GEM_TENDER_AI_BATCH_ITEM_USAGE.output_tokens AS output_tokens
            FROM GEM_TENDER_AI_BATCH_ITEMS
            LEFT JOIN GEM_TENDER_AI_BATCH_ITEM_DECISIONS
                ON GEM_TENDER_AI_BATCH_ITEM_DECISIONS.item_id = GEM_TENDER_AI_BATCH_ITEMS.id
            LEFT JOIN GEM_TENDER_AI_BATCH_ITEM_USAGE
                ON GEM_TENDER_AI_BATCH_ITEM_USAGE.item_id = GEM_TENDER_AI_BATCH_ITEMS.id
            WHERE GEM_TENDER_AI_BATCH_ITEMS.run_id = ${run_id}
            ORDER BY GEM_TENDER_AI_BATCH_ITEMS.position ASC, GEM_TENDER_AI_BATCH_ITEMS.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTenderAiBatchItemsByRunId: ${error}`);
            return [];
        });
}
