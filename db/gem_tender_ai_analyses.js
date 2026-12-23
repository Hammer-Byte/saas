import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";
import { getIstDateTime } from "../libs/date.js";

export async function getGemTenderAiAnalysisByTenderId({ tender_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_TENDER_AI_ANALYSES
            WHERE tender_id = ${tender_id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderAiAnalysisByTenderId: ${error}`);
            return null;
        });
}

/**
 * AI scan pick: random still-active tenders with no assignee and no AI analysis yet, whose bid ends within
 * date_from..date_to (YYYY-MM-DD, inclusive) and, when category ids are given, that belong to one of them.
 */
export async function getGemTendersForAiScan({
    count = 10,
    date_from,
    date_to,
    tender_category_ids = [],
}) {
    const from = `${date_from} 00:00:00`;
    const until = `${date_to} 23:59:59`;
    const limit = Math.max(1, Math.min(Number(count) || 10, 5000));
    const filterCategories = tender_category_ids.length ? 1 : 0;
    const categoryIds = tender_category_ids.length ? tender_category_ids : [0];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT GEM_TENDERS.id, GEM_TENDERS.tender_id, GEM_TENDERS.extracted_text
            FROM GEM_TENDERS
            LEFT JOIN GEM_TENDER_AI_ANALYSES
                ON GEM_TENDER_AI_ANALYSES.tender_id = GEM_TENDERS.id
            WHERE GEM_TENDER_AI_ANALYSES.id IS NULL
              AND GEM_TENDERS.assignee_user_id IS NULL
              AND GEM_TENDERS.unattended = FALSE
              AND GEM_TENDERS.missed = FALSE
              AND GEM_TENDERS.hidden = FALSE
              AND GEM_TENDERS.extracted_text IS NOT NULL
              AND GEM_TENDERS.end_date_time IS NOT NULL
              AND GEM_TENDERS.end_date_time >= ${from}
              AND GEM_TENDERS.end_date_time <= ${until}
              AND (
                    ${filterCategories} = 0
                    OR GEM_TENDERS.tender_category_id IN ${sql(categoryIds)}
                    OR EXISTS (
                        SELECT 1
                        FROM GEM_TENDER_ASSIGNED_CATEGORIES
                        WHERE GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id = GEM_TENDERS.id
                          AND GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id IN ${sql(categoryIds)}
                    )
                  )
            ORDER BY RAND()
            LIMIT ${limit}
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTendersForAiScan: ${error}`);
            return [];
        });
}

/** How many tenders the AI scan could pick for these choices (same conditions as getGemTendersForAiScan, no limit). */
export async function countGemTendersForAiScan({ date_from, date_to, tender_category_ids = [] }) {
    const from = `${date_from} 00:00:00`;
    const until = `${date_to} 23:59:59`;
    const filterCategories = tender_category_ids.length ? 1 : 0;
    const categoryIds = tender_category_ids.length ? tender_category_ids : [0];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT COUNT(*) AS total
            FROM GEM_TENDERS
            LEFT JOIN GEM_TENDER_AI_ANALYSES
                ON GEM_TENDER_AI_ANALYSES.tender_id = GEM_TENDERS.id
            WHERE GEM_TENDER_AI_ANALYSES.id IS NULL
              AND GEM_TENDERS.assignee_user_id IS NULL
              AND GEM_TENDERS.unattended = FALSE
              AND GEM_TENDERS.missed = FALSE
              AND GEM_TENDERS.hidden = FALSE
              AND GEM_TENDERS.extracted_text IS NOT NULL
              AND GEM_TENDERS.end_date_time IS NOT NULL
              AND GEM_TENDERS.end_date_time >= ${from}
              AND GEM_TENDERS.end_date_time <= ${until}
              AND (
                    ${filterCategories} = 0
                    OR GEM_TENDERS.tender_category_id IN ${sql(categoryIds)}
                    OR EXISTS (
                        SELECT 1
                        FROM GEM_TENDER_ASSIGNED_CATEGORIES
                        WHERE GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id = GEM_TENDERS.id
                          AND GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id IN ${sql(categoryIds)}
                    )
                  )
        `,
    )
        .then((result) => Number(result?.[0]?.total) || 0)
        .catch((error) => {
            logger.error(`countGemTendersForAiScan: ${error}`);
            return 0;
        });
}

/** Stores the analysis for a tender, replacing an earlier one (used by the manual "Run AI analysis" button). */
export async function upsertGemTenderAiAnalysis({
    tender_id,
    ai_rule_id,
    model,
    status = null,
    description = null,
    raw_json = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_AI_ANALYSES (
                tender_id, ai_rule_id, model, status, description, raw_json, analyzed_on
            ) VALUES (
                ${tender_id},
                ${ai_rule_id},
                ${String(model || "").slice(0, 64)},
                ${status ? String(status).slice(0, 128) : null},
                ${description ? String(description) : null},
                ${raw_json ? String(raw_json) : null},
                ${getIstDateTime()}
            )
            ON DUPLICATE KEY UPDATE
                ai_rule_id = VALUES(ai_rule_id),
                model = VALUES(model),
                status = VALUES(status),
                description = VALUES(description),
                raw_json = VALUES(raw_json),
                analyzed_on = VALUES(analyzed_on)
        `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`upsertGemTenderAiAnalysis: ${error}`);
            return false;
        });
}
