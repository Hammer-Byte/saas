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

/**
 * Random still-active tenders with no AI analysis yet, filtered by the saved settings.
 * `untouched` = no assignee; `unassigned` = no eligibility/scope status yet. Each is yes | no | any.
 */
export async function getGemTendersForAiAnalysis({
    batch_size = 10,
    untouched = "yes",
    unassigned = "yes",
    ends_from_days = 0,
    ends_within_days = 15,
}) {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const from = getIstDateTime(new Date(now + ends_from_days * dayMs));
    const until = getIstDateTime(new Date(now + ends_within_days * dayMs));
    const limit = Math.max(1, Math.min(Number(batch_size) || 10, 100));
    const anyUntouched = untouched === "any" ? 1 : 0;
    const wantUntouched = untouched === "yes" ? 1 : 0;
    const anyUnassigned = unassigned === "any" ? 1 : 0;
    const wantUnassigned = unassigned === "yes" ? 1 : 0;
    return await executeSQLQuery(
        (sql) => sql`
            SELECT GEM_TENDERS.id, GEM_TENDERS.tender_id, GEM_TENDERS.extracted_text
            FROM GEM_TENDERS
            LEFT JOIN GEM_TENDER_AI_ANALYSES
                ON GEM_TENDER_AI_ANALYSES.tender_id = GEM_TENDERS.id
            WHERE GEM_TENDER_AI_ANALYSES.id IS NULL
              AND (${anyUntouched} = 1 OR (GEM_TENDERS.assignee_user_id IS NULL) = ${wantUntouched})
              AND (${anyUnassigned} = 1 OR (
                    GEM_TENDERS.eligible = FALSE
                    AND GEM_TENDERS.probably_eligible = FALSE
                    AND GEM_TENDERS.ineligible = FALSE
                    AND GEM_TENDERS.in_scope = FALSE
                    AND GEM_TENDERS.out_of_scope = FALSE
                    AND (GEM_TENDERS.requires_review IS NULL OR GEM_TENDERS.requires_review = 0)
                  ) = ${wantUnassigned})
              AND GEM_TENDERS.unattended = FALSE
              AND GEM_TENDERS.missed = FALSE
              AND GEM_TENDERS.hidden = FALSE
              AND GEM_TENDERS.extracted_text IS NOT NULL
              AND GEM_TENDERS.end_date_time IS NOT NULL
              AND GEM_TENDERS.end_date_time > ${from}
              AND GEM_TENDERS.end_date_time <= ${until}
            ORDER BY RAND()
            LIMIT ${limit}
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTendersForAiAnalysis: ${error}`);
            return [];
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
