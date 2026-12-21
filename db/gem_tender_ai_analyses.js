import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";
import { getIstDateTime } from "../libs/date.js";

export async function createGemTenderAiAnalysis({
    tender_id,
    ai_rule_id,
    model,
    status = null,
    description = null,
    raw_json = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT IGNORE INTO GEM_TENDER_AI_ANALYSES ${sql(
                {
                    tender_id,
                    ai_rule_id,
                    model: String(model || "").slice(0, 64),
                    status: status ? String(status).slice(0, 128) : null,
                    description: description ? String(description) : null,
                    raw_json: raw_json ? String(raw_json) : null,
                },
                "tender_id",
                "ai_rule_id",
                "model",
                "status",
                "description",
                "raw_json",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderAiAnalysis: ${error}`);
        });
}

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

/** Random open, unassigned, untouched tenders ending within `within_days` that have no AI analysis yet. */
export async function getGemTendersForAiAnalysis({ within_days = 15, limit = 10 }) {
    const now = new Date();
    const from = getIstDateTime(now);
    const until = getIstDateTime(new Date(now.getTime() + within_days * 24 * 60 * 60 * 1000));
    const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 50));
    return await executeSQLQuery(
        (sql) => sql`
            SELECT GEM_TENDERS.id, GEM_TENDERS.tender_id, GEM_TENDERS.extracted_text
            FROM GEM_TENDERS
            LEFT JOIN GEM_TENDER_AI_ANALYSES
                ON GEM_TENDER_AI_ANALYSES.tender_id = GEM_TENDERS.id
            WHERE GEM_TENDER_AI_ANALYSES.id IS NULL
              AND GEM_TENDERS.assignee_user_id IS NULL
              AND GEM_TENDERS.eligible = FALSE
              AND GEM_TENDERS.probably_eligible = FALSE
              AND GEM_TENDERS.ineligible = FALSE
              AND GEM_TENDERS.in_scope = FALSE
              AND GEM_TENDERS.out_of_scope = FALSE
              AND GEM_TENDERS.unattended = FALSE
              AND GEM_TENDERS.missed = FALSE
              AND GEM_TENDERS.hidden = FALSE
              AND (GEM_TENDERS.requires_review IS NULL OR GEM_TENDERS.requires_review = 0)
              AND GEM_TENDERS.extracted_text IS NOT NULL
              AND GEM_TENDERS.end_date_time IS NOT NULL
              AND GEM_TENDERS.end_date_time > ${from}
              AND GEM_TENDERS.end_date_time <= ${until}
            ORDER BY RAND()
            LIMIT ${safeLimit}
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTendersForAiAnalysis: ${error}`);
            return [];
        });
}
