import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_STAGES } from "../constants.js";
import { executeSQLQuery } from "../libs/db.js";
import { getIstDateTime, toDbDateTime } from "../libs/date.js";
import {
    attachAssignedCategoriesToTender,
    attachAssignedCategoriesToTenders,
} from "./gem_tender_assigned_categories.js";

function serializeSpecificationLinks(specification_links) {
    if (specification_links == null) {
        return null;
    }
    if (typeof specification_links === "string") {
        return specification_links || null;
    }
    if (!Array.isArray(specification_links) || !specification_links.length) {
        return null;
    }
    return JSON.stringify(specification_links);
}

function asMseFlag(value) {
    if (value === true || value === 1 || value === "1") return 1;
    if (value === false || value === 0 || value === "0") return 0;
    return null;
}

export async function createGemTender({
    category_group_id = null,
    tender_category_id = null,
    tender_id,
    document = null,
    document_media_id = null,
    in_scope_phrase = null,
    in_scope_phrases_json = null,
    vendor_match_phrases_json = null,
    extracted_text = null,
    location = null,
    start_date_time = null,
    end_date_time = null,
    ministry = null,
    department = null,
    organization = null,
    office = null,
    hod_email = null,
    buyer_email = null,
    buyer_phone = null,
    buyer_name = null,
    required_minimum_average_turnover = null,
    required_past_experice_years = null,
    mse_experience_relaxation = null,
    mse_turnover_relaxation = null,
    asked_documents = null,
    specification_links = null,
    quantity = 0,
    emd_amount = 0,
    is_product = false,
    is_service = false,
    assignee_user_id = null,
    requires_review = false,
}) {
    const quantityValue = Number(quantity);
    const safeQuantity =
        Number.isFinite(quantityValue) && quantityValue > 0 ? Math.round(quantityValue) : 0;
    const emdValue = Number(emd_amount);
    const safeEmdAmount =
        Number.isFinite(emdValue) && emdValue > 0 ? Math.round(emdValue * 100) / 100 : 0;
    const documentMediaId =
        document_media_id != null && Number(document_media_id) >= 1
            ? Number(document_media_id)
            : null;
    const inScopePhrase = in_scope_phrase ? String(in_scope_phrase).slice(0, 255) : null;
    const phrasesJson =
        in_scope_phrases_json == null
            ? null
            : typeof in_scope_phrases_json === "string"
              ? in_scope_phrases_json
              : JSON.stringify(in_scope_phrases_json);
    const vendorPhrasesJson =
        vendor_match_phrases_json == null
            ? null
            : typeof vendor_match_phrases_json === "string"
              ? vendor_match_phrases_json
              : JSON.stringify(vendor_match_phrases_json);
    const extractedText =
        extracted_text == null || !String(extracted_text).trim()
            ? null
            : String(extracted_text);
    const locationValue = location ? String(location).trim().slice(0, 512) || null : null;

    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDERS ${sql(
                {
                    category_group_id:
                        category_group_id != null && Number(category_group_id) >= 1
                            ? Number(category_group_id)
                            : null,
                    tender_category_id:
                        tender_category_id != null && Number(tender_category_id) >= 1
                            ? Number(tender_category_id)
                            : null,
                    tender_id,
                    document,
                    document_media_id: documentMediaId,
                    in_scope_phrase: inScopePhrase,
                    in_scope_phrases_json: phrasesJson,
                    vendor_match_phrases_json: vendorPhrasesJson,
                    extracted_text: extractedText,
                    location: locationValue,
                    start_date_time: toDbDateTime(start_date_time),
                    end_date_time: toDbDateTime(end_date_time),
                    ministry,
                    department,
                    organization,
                    office,
                    hod_email,
                    buyer_email,
                    buyer_phone,
                    buyer_name,
                    required_minimum_average_turnover,
                    required_past_experice_years,
                    mse_experience_relaxation: asMseFlag(mse_experience_relaxation),
                    mse_turnover_relaxation: asMseFlag(mse_turnover_relaxation),
                    asked_documents,
                    specification_links: serializeSpecificationLinks(specification_links),
                    quantity: safeQuantity,
                    emd_amount: safeEmdAmount,
                    ...(is_product ? { is_product: true } : {}),
                    ...(is_service ? { is_service: true } : {}),
                    ...(assignee_user_id != null && Number(assignee_user_id) >= 1
                        ? { assignee_user_id: Number(assignee_user_id) }
                        : {}),
                    ...(requires_review ? { requires_review: true } : {}),
                },
                "category_group_id",
                "tender_category_id",
                "tender_id",
                "document",
                "document_media_id",
                "in_scope_phrase",
                "in_scope_phrases_json",
                "vendor_match_phrases_json",
                "extracted_text",
                "location",
                "start_date_time",
                "end_date_time",
                "ministry",
                "department",
                "organization",
                "office",
                "hod_email",
                "buyer_email",
                "buyer_phone",
                "buyer_name",
                "required_minimum_average_turnover",
                "required_past_experice_years",
                "mse_experience_relaxation",
                "mse_turnover_relaxation",
                "asked_documents",
                "specification_links",
                "quantity",
                "emd_amount",
                ...(is_product ? ["is_product"] : []),
                ...(is_service ? ["is_service"] : []),
                ...(assignee_user_id != null && Number(assignee_user_id) >= 1 ? ["assignee_user_id"] : []),
                ...(requires_review ? ["requires_review"] : []),
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTender: ${error}`);
        });
}

export async function updateGemTenderScanDetailsById({
    id,
    document = null,
    document_media_id = null,
    extracted_text = null,
    location = null,
    start_date_time = null,
    end_date_time = null,
    ministry = null,
    department = null,
    organization = null,
    office = null,
    hod_email = null,
    buyer_email = null,
    buyer_phone = null,
    buyer_name = null,
    required_minimum_average_turnover = null,
    required_past_experice_years = null,
    mse_experience_relaxation = null,
    mse_turnover_relaxation = null,
    asked_documents = null,
    specification_links = null,
    quantity = 0,
    emd_amount = 0,
}) {
    const quantityValue = Number(quantity);
    const safeQuantity =
        Number.isFinite(quantityValue) && quantityValue > 0 ? Math.round(quantityValue) : 0;
    const emdValue = Number(emd_amount);
    const safeEmdAmount =
        Number.isFinite(emdValue) && emdValue > 0 ? Math.round(emdValue * 100) / 100 : 0;
    const documentMediaId =
        document_media_id != null && Number(document_media_id) >= 1
            ? Number(document_media_id)
            : null;
    const extractedTextValue =
        extracted_text == null || !String(extracted_text).trim()
            ? null
            : String(extracted_text);

    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDERS
            SET
                document = ${document},
                document_media_id = ${documentMediaId},
                extracted_text = ${extractedTextValue},
                location = ${location ? String(location).trim().slice(0, 512) || null : null},
                start_date_time = ${toDbDateTime(start_date_time)},
                end_date_time = ${toDbDateTime(end_date_time)},
                ministry = ${ministry},
                department = ${department},
                organization = ${organization},
                office = ${office},
                hod_email = ${hod_email},
                buyer_email = ${buyer_email},
                buyer_phone = ${buyer_phone},
                buyer_name = ${buyer_name},
                required_minimum_average_turnover = ${required_minimum_average_turnover},
                required_past_experice_years = ${required_past_experice_years},
                mse_experience_relaxation = ${asMseFlag(mse_experience_relaxation)},
                mse_turnover_relaxation = ${asMseFlag(mse_turnover_relaxation)},
                asked_documents = ${asked_documents},
                specification_links = ${serializeSpecificationLinks(specification_links)},
                quantity = ${safeQuantity},
                emd_amount = ${safeEmdAmount}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanDetailsById: ${error}`);
    });
}

/** Closed/rejected tenders that still have cached bid or specification media. */
export async function getGemTendersWithCachedSourceMediaForCleanup() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, document_media_id, specification_links
            FROM GEM_TENDERS
            WHERE (
                out_of_scope = TRUE
                OR missed = TRUE
                OR unattended = TRUE
                OR ineligible = TRUE
            )
            AND (
                document_media_id IS NOT NULL
                OR (
                    specification_links IS NOT NULL
                    AND specification_links LIKE '%media_id%'
                )
            )
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTendersWithCachedSourceMediaForCleanup: ${error}`);
            return [];
        });
}

export async function clearGemTenderCachedSourceMedia({ id, specification_links = null }) {
    const tenderId = Number(id);
    if (!(tenderId >= 1)) {
        return;
    }
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDERS
            SET
                document_media_id = NULL,
                specification_links = ${serializeSpecificationLinks(specification_links)}
            WHERE id = ${tenderId}
        `,
    ).catch((error) => {
        logger.error(`clearGemTenderCachedSourceMedia: ${error}`);
    });
}

/** All known GeM bid numbers — used to skip re-download during scan. */
export async function getAllGemTenderIds() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, tender_id
            FROM GEM_TENDERS
        `,
    )
        .then((rows) => {
            const map = new Map();
            for (const row of rows || []) {
                const tid = String(row?.tender_id || "").trim();
                const id = Number(row?.id);
                if (tid && id >= 1) map.set(tid, id);
            }
            return map;
        })
        .catch((error) => {
            logger.error(`getAllGemTenderIds: ${error}`);
            return new Map();
        });
}

/** GeM bid number -> row id for the given bid numbers (to link scan results to the tender page). */
export async function getGemTenderRowIdsByTenderIds({ tender_ids }) {
    const ids = [...new Set((tender_ids || []).map((id) => String(id || "").trim()).filter(Boolean))];
    if (!ids.length) return new Map();
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, tender_id
            FROM GEM_TENDERS
            WHERE tender_id IN ${sql(ids)}
        `,
    )
        .then((rows) => new Map(Array.from(rows ?? []).map((row) => [String(row.tender_id), Number(row.id)])))
        .catch((error) => {
            logger.error(`getGemTenderRowIdsByTenderIds: ${error}`);
            return new Map();
        });
}

export async function updateGemTenderDateAndContactById({
    id,
    end_date_time = null,
    start_date_time = null,
    hod_email = null,
    buyer_email = null,
    buyer_phone = null,
    buyer_name = null,
}) {
    const endDt = toDbDateTime(end_date_time);
    const startDt = toDbDateTime(start_date_time);
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDERS
            SET
                end_date_time = COALESCE(${endDt}, end_date_time),
                start_date_time = COALESCE(${startDt}, start_date_time),
                hod_email = COALESCE(${hod_email}, hod_email),
                buyer_email = COALESCE(${buyer_email}, buyer_email),
                buyer_phone = COALESCE(${buyer_phone}, buyer_phone),
                buyer_name = COALESCE(${buyer_name}, buyer_name)
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderDateAndContactById: ${error}`);
    });
}

/**
 * Start / end dates read off the GeM result card (already "YYYY-MM-DD HH:mm:ss", IST).
 * Returns true only when a date actually changed.
 */
export async function updateGemTenderDatesById({ id, start_date_time = null, end_date_time = null }) {
    try {
        const result = await executeSQLQuery(
            (sql) => sql`
                UPDATE GEM_TENDERS
                SET
                    start_date_time = COALESCE(${start_date_time}, start_date_time),
                    end_date_time = COALESCE(${end_date_time}, end_date_time)
                WHERE id = ${id}
                  AND (
                      NOT (start_date_time <=> COALESCE(${start_date_time}, start_date_time))
                      OR NOT (end_date_time <=> COALESCE(${end_date_time}, end_date_time))
                  )
            `,
        );
        const affected = Number(result?.affectedRows ?? result?.changes ?? 0);
        return Number.isFinite(affected) && affected > 0;
    } catch (error) {
        logger.error(`updateGemTenderDatesById: ${error}`);
        return false;
    }
}

/** Tenders missing extracted PDF text (for scan-time backfill from cached MEDIA). */
export async function getGemTendersMissingExtractedText() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                id,
                tender_id,
                document_media_id,
                specification_links,
                in_scope_phrase,
                in_scope_phrases_json,
                tender_category_id,
                is_product,
                is_service,
                extracted_text
            FROM GEM_TENDERS
            WHERE extracted_text IS NULL
               OR TRIM(extracted_text) = ''
        `,
    )
        .then((rows) => rows || [])
        .catch((error) => {
            logger.error(`getGemTendersMissingExtractedText: ${error}`);
            return [];
        });
}

export async function updateGemTenderExtractedScopeById({
    id,
    extracted_text = null,
    in_scope_phrase = undefined,
    in_scope_phrases_json = undefined,
    tender_category_id = undefined,
}) {
    const tenderId = Number(id);
    if (!(tenderId >= 1)) {
        throw new Error("updateGemTenderExtractedScopeById: invalid id");
    }

    const extractedTextValue =
        extracted_text == null || !String(extracted_text).trim()
            ? null
            : String(extracted_text);

    const hasPhrase = in_scope_phrase !== undefined;
    const hasPhrasesJson = in_scope_phrases_json !== undefined;
    const hasCategory = tender_category_id !== undefined;
    const phraseValue = hasPhrase
        ? in_scope_phrase
            ? String(in_scope_phrase).slice(0, 255)
            : null
        : undefined;
    const phrasesJsonValue = hasPhrasesJson
        ? in_scope_phrases_json == null
            ? null
            : typeof in_scope_phrases_json === "string"
              ? in_scope_phrases_json
              : JSON.stringify(in_scope_phrases_json)
        : undefined;
    const categoryValue = hasCategory
        ? tender_category_id != null && Number(tender_category_id) >= 1
            ? Number(tender_category_id)
            : null
        : undefined;

    await executeSQLQuery((sql) => {
        if (hasPhrase && hasPhrasesJson && hasCategory) {
            return sql`
                UPDATE GEM_TENDERS
                SET
                    extracted_text = ${extractedTextValue},
                    in_scope_phrase = ${phraseValue},
                    in_scope_phrases_json = ${phrasesJsonValue},
                    tender_category_id = ${categoryValue}
                WHERE id = ${tenderId}
            `;
        }
        if (hasPhrase && hasPhrasesJson) {
            return sql`
                UPDATE GEM_TENDERS
                SET
                    extracted_text = ${extractedTextValue},
                    in_scope_phrase = ${phraseValue},
                    in_scope_phrases_json = ${phrasesJsonValue}
                WHERE id = ${tenderId}
            `;
        }
        if (hasPhrase) {
            return sql`
                UPDATE GEM_TENDERS
                SET
                    extracted_text = ${extractedTextValue},
                    in_scope_phrase = ${phraseValue}
                WHERE id = ${tenderId}
            `;
        }
        if (hasPhrasesJson) {
            return sql`
                UPDATE GEM_TENDERS
                SET
                    extracted_text = ${extractedTextValue},
                    in_scope_phrases_json = ${phrasesJsonValue}
                WHERE id = ${tenderId}
            `;
        }
        return sql`
            UPDATE GEM_TENDERS
            SET extracted_text = ${extractedTextValue}
            WHERE id = ${tenderId}
        `;
    }).catch((error) => {
        logger.error(`updateGemTenderExtractedScopeById: ${error}`);
    });
}

export async function getAllGemTenders({ from, to }) {
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(String(from || "")) || !datePattern.test(String(to || ""))) {
        return [];
    }

    const rangeStart = from <= to ? from : to;
    const rangeEnd = from <= to ? to : from;
    const startDateTime = `${rangeStart} 00:00:00`;
    const endDateTime = `${rangeEnd} 23:59:59`;

    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDERS.id,
                GEM_TENDERS.category_group_id,
                GEM_TENDERS.tender_category_id,
                GEM_TENDERS.tender_id,
                GEM_TENDERS.end_date_time,
                GEM_TENDERS.ministry,
                GEM_TENDERS.department,
                GEM_TENDERS.organization,
                GEM_TENDERS.office,
                GEM_TENDERS.buyer_phone,
                GEM_TENDERS.buyer_name,
                GEM_TENDERS.required_past_experice_years,
                GEM_TENDERS.mse_experience_relaxation,
                GEM_TENDERS.mse_turnover_relaxation,
                GEM_TENDERS.quantity,
                GEM_TENDERS.emd_amount,
                GEM_TENDERS.eligible,
                GEM_TENDERS.probably_eligible,
                GEM_TENDERS.in_scope,
                GEM_TENDERS.ineligible,
                GEM_TENDERS.out_of_scope,
                GEM_TENDERS.requires_review,
                GEM_TENDERS.missed,
                GEM_TENDERS.unattended,
                GEM_TENDERS.hidden,
                GEM_TENDERS.locked,
                GEM_TENDERS.lock_message,
                GEM_TENDERS.stage,
                GEM_TENDERS.assignee_user_id,
                GEM_TENDERS.priority,
                GEM_TENDERS.is_product,
                GEM_TENDERS.is_service,
                GEM_CATEGORY_GROUPS.name AS category_group_name,
                GEM_TENDER_CATEGORIES.name AS tender_category_name,
                GEM_TENDER_CATEGORIES.kind AS tender_category_kind,
                GEM_TENDER_CATEGORIES.quantity_applicable AS tender_category_quantity_applicable,
                GEM_TENDER_CATEGORIES.quantity_min AS tender_category_quantity_min,
                GEM_TENDER_CATEGORIES.quantity_max AS tender_category_quantity_max,
                USERS.full_name AS assignee_full_name,
                USERS.email AS assignee_email,
                GEM_TENDER_AI_ANALYSES.id AS ai_analysis_id,
                GEM_TENDER_AI_ANALYSES.status AS ai_status
            FROM GEM_TENDERS
            LEFT JOIN GEM_CATEGORY_GROUPS
                ON GEM_CATEGORY_GROUPS.id = GEM_TENDERS.category_group_id
            LEFT JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDERS.tender_category_id
            LEFT JOIN USERS
                ON USERS.id = GEM_TENDERS.assignee_user_id
            LEFT JOIN GEM_TENDER_AI_ANALYSES
                ON GEM_TENDER_AI_ANALYSES.tender_id = GEM_TENDERS.id
            WHERE GEM_TENDERS.end_date_time IS NOT NULL
              AND GEM_TENDERS.end_date_time >= ${startDateTime}
              AND GEM_TENDERS.end_date_time <= ${endDateTime}
            ORDER BY GEM_TENDERS.end_date_time ASC, GEM_TENDERS.id DESC
        `,
    )
        .then((result) => attachAssignedCategoriesToTenders(Array.from(result ?? [])))
        .catch((error) => {
            logger.error(`getAllGemTenders: ${error}`);
            return [];
        });
}

/** Find tenders by tender ID, buyer, category or assignee name, regardless of end date. */
export async function searchGemTenders({ search }) {
    const term = String(search || "").trim().slice(0, 128);
    if (term.length < 2) return [];
    const like = `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDERS.id,
                GEM_TENDERS.category_group_id,
                GEM_TENDERS.tender_category_id,
                GEM_TENDERS.tender_id,
                GEM_TENDERS.end_date_time,
                GEM_TENDERS.ministry,
                GEM_TENDERS.department,
                GEM_TENDERS.organization,
                GEM_TENDERS.office,
                GEM_TENDERS.buyer_phone,
                GEM_TENDERS.buyer_name,
                GEM_TENDERS.required_past_experice_years,
                GEM_TENDERS.mse_experience_relaxation,
                GEM_TENDERS.mse_turnover_relaxation,
                GEM_TENDERS.quantity,
                GEM_TENDERS.emd_amount,
                GEM_TENDERS.eligible,
                GEM_TENDERS.probably_eligible,
                GEM_TENDERS.in_scope,
                GEM_TENDERS.ineligible,
                GEM_TENDERS.out_of_scope,
                GEM_TENDERS.requires_review,
                GEM_TENDERS.missed,
                GEM_TENDERS.unattended,
                GEM_TENDERS.hidden,
                GEM_TENDERS.locked,
                GEM_TENDERS.lock_message,
                GEM_TENDERS.stage,
                GEM_TENDERS.assignee_user_id,
                GEM_TENDERS.priority,
                GEM_TENDERS.is_product,
                GEM_TENDERS.is_service,
                GEM_CATEGORY_GROUPS.name AS category_group_name,
                GEM_TENDER_CATEGORIES.name AS tender_category_name,
                GEM_TENDER_CATEGORIES.kind AS tender_category_kind,
                GEM_TENDER_CATEGORIES.quantity_applicable AS tender_category_quantity_applicable,
                GEM_TENDER_CATEGORIES.quantity_min AS tender_category_quantity_min,
                GEM_TENDER_CATEGORIES.quantity_max AS tender_category_quantity_max,
                USERS.full_name AS assignee_full_name,
                USERS.email AS assignee_email,
                GEM_TENDER_AI_ANALYSES.id AS ai_analysis_id,
                GEM_TENDER_AI_ANALYSES.status AS ai_status
            FROM GEM_TENDERS
            LEFT JOIN GEM_CATEGORY_GROUPS
                ON GEM_CATEGORY_GROUPS.id = GEM_TENDERS.category_group_id
            LEFT JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDERS.tender_category_id
            LEFT JOIN USERS
                ON USERS.id = GEM_TENDERS.assignee_user_id
            LEFT JOIN GEM_TENDER_AI_ANALYSES
                ON GEM_TENDER_AI_ANALYSES.tender_id = GEM_TENDERS.id
            WHERE GEM_TENDERS.tender_id LIKE ${like}
               OR GEM_TENDERS.ministry LIKE ${like}
               OR GEM_TENDERS.department LIKE ${like}
               OR GEM_TENDERS.organization LIKE ${like}
               OR GEM_TENDERS.office LIKE ${like}
               OR GEM_TENDERS.buyer_name LIKE ${like}
               OR GEM_TENDER_CATEGORIES.name LIKE ${like}
               OR EXISTS (
                    SELECT 1
                    FROM GEM_TENDER_ASSIGNED_CATEGORIES
                    INNER JOIN GEM_TENDER_CATEGORIES AS assigned_categories
                        ON assigned_categories.id = GEM_TENDER_ASSIGNED_CATEGORIES.tender_category_id
                    WHERE GEM_TENDER_ASSIGNED_CATEGORIES.gem_tender_id = GEM_TENDERS.id
                      AND assigned_categories.name LIKE ${like}
               )
               OR USERS.full_name LIKE ${like}
            ORDER BY GEM_TENDERS.end_date_time DESC, GEM_TENDERS.id DESC
            LIMIT 300
        `,
    )
        .then((result) => attachAssignedCategoriesToTenders(Array.from(result ?? [])))
        .catch((error) => {
            logger.error(`searchGemTenders: ${error}`);
            return [];
        });
}

/**
 * Per assignee: current open workload (no date filter) and tenders missed with a due date in the range.
 * Unassigned tenders that went unattended in the range come back as one row with assignee_user_id NULL.
 */
export async function getGemTenderAssigneeWorkload({ from, to }) {
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(String(from || "")) || !datePattern.test(String(to || ""))) {
        return [];
    }

    const rangeStart = from <= to ? from : to;
    const rangeEnd = from <= to ? to : from;
    const startDateTime = `${rangeStart} 00:00:00`;
    const endDateTime = `${rangeEnd} 23:59:59`;

    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDERS.assignee_user_id,
                USERS.full_name AS assignee_full_name,
                USERS.email AS assignee_email,
                SUM(
                    GEM_TENDERS.assignee_user_id IS NOT NULL
                    AND GEM_TENDERS.locked = 0
                    AND GEM_TENDERS.eligible = FALSE
                    AND GEM_TENDERS.probably_eligible = FALSE
                    AND GEM_TENDERS.in_scope = FALSE
                    AND GEM_TENDERS.ineligible = FALSE
                    AND GEM_TENDERS.out_of_scope = FALSE
                ) AS open_undecided,
                SUM(
                    GEM_TENDERS.assignee_user_id IS NOT NULL
                    AND GEM_TENDERS.locked = 0
                    AND (
                        GEM_TENDERS.eligible = TRUE
                        OR GEM_TENDERS.probably_eligible = TRUE
                        OR GEM_TENDERS.in_scope = TRUE
                    )
                    AND (GEM_TENDERS.stage IS NULL OR GEM_TENDERS.stage <> ${GEM_TENDER_STAGES.FILED})
                ) AS open_in_progress,
                SUM(
                    GEM_TENDERS.missed = TRUE
                    AND GEM_TENDERS.end_date_time >= ${startDateTime}
                    AND GEM_TENDERS.end_date_time <= ${endDateTime}
                ) AS missed_in_range,
                SUM(
                    GEM_TENDERS.unattended = TRUE
                    AND GEM_TENDERS.end_date_time >= ${startDateTime}
                    AND GEM_TENDERS.end_date_time <= ${endDateTime}
                ) AS unattended_in_range
            FROM GEM_TENDERS
            LEFT JOIN USERS
                ON USERS.id = GEM_TENDERS.assignee_user_id
            WHERE GEM_TENDERS.assignee_user_id IS NOT NULL
               OR (
                    GEM_TENDERS.unattended = TRUE
                    AND GEM_TENDERS.end_date_time >= ${startDateTime}
                    AND GEM_TENDERS.end_date_time <= ${endDateTime}
               )
            GROUP BY GEM_TENDERS.assignee_user_id, USERS.full_name, USERS.email
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTenderAssigneeWorkload: ${error}`);
            return [];
        });
}

export async function getGemTenderById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDERS.*,
                GEM_CATEGORY_GROUPS.name AS category_group_name,
                GEM_TENDER_CATEGORIES.name AS tender_category_name,
                GEM_TENDER_CATEGORIES.kind AS tender_category_kind,
                GEM_TENDER_CATEGORIES.quantity_applicable AS tender_category_quantity_applicable,
                GEM_TENDER_CATEGORIES.quantity_min AS tender_category_quantity_min,
                GEM_TENDER_CATEGORIES.quantity_max AS tender_category_quantity_max,
                USERS.full_name AS assignee_full_name,
                USERS.email AS assignee_email,
                GEM_TENDER_AI_ANALYSES.id AS ai_analysis_id,
                GEM_TENDER_AI_ANALYSES.status AS ai_status,
                GEM_TENDER_AI_ANALYSES.description AS ai_description,
                GEM_TENDER_AI_ANALYSES.model AS ai_model,
                GEM_TENDER_AI_ANALYSES.analyzed_on AS ai_analyzed_on,
                GEM_TENDER_AI_ANALYSES.raw_json AS ai_raw_json
            FROM GEM_TENDERS
            LEFT JOIN GEM_CATEGORY_GROUPS
                ON GEM_CATEGORY_GROUPS.id = GEM_TENDERS.category_group_id
            LEFT JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_TENDERS.tender_category_id
            LEFT JOIN USERS
                ON USERS.id = GEM_TENDERS.assignee_user_id
            LEFT JOIN GEM_TENDER_AI_ANALYSES
                ON GEM_TENDER_AI_ANALYSES.tender_id = GEM_TENDERS.id
            WHERE GEM_TENDERS.id = ${id}
        `,
    )
        .then((result) =>
            result.length ? attachAssignedCategoriesToTender(result[0]) : null,
        )
        .catch((error) => {
            logger.error(`getGemTenderById: ${error}`);
            return null;
        });
}

/**
 * Partial update: only columns present on `patch` are written.
 * Pass explicit `null` to clear nullable fields. Omit a key to leave it unchanged.
 */
export async function updateGemTenderById(patch = {}) {
    const id = Number(patch.id);
    if (!(id >= 1)) {
        throw new Error("updateGemTenderById: invalid id");
    }

    const has = (key) => Object.prototype.hasOwnProperty.call(patch, key);
    const assignments = [];

    const pushAssignment = (column, value) => {
        assignments.push({ column, value });
    };

    if (has("hidden")) {
        pushAssignment("hidden", !!patch.hidden);
    }
    for (const flag of [
        "eligible",
        "probably_eligible",
        "in_scope",
        "ineligible",
        "out_of_scope",
        "requires_review",
        "missed",
        "unattended",
        "is_product",
        "is_service",
    ]) {
        if (has(flag)) {
            pushAssignment(flag, !!patch[flag]);
        }
    }
    if (has("filed")) {
        pushAssignment("filed", !!patch.filed);
    }
    if (has("quote")) {
        pushAssignment("quote", patch.quote == null ? null : String(patch.quote));
    }
    if (has("buyer_phone")) {
        const phone =
            patch.buyer_phone == null || !String(patch.buyer_phone).trim()
                ? null
                : String(patch.buyer_phone).trim().slice(0, 64);
        pushAssignment("buyer_phone", phone);
    }
    if (has("priority")) {
        pushAssignment("priority", String(patch.priority || "p5").toLowerCase());
    }
    if (has("priority_manual")) {
        pushAssignment("priority_manual", patch.priority_manual ? 1 : 0);
    }
    if (has("stage")) {
        pushAssignment("stage", patch.stage == null ? null : String(patch.stage));
    }
    if (has("assignee_user_id")) {
        const assigneeId =
            patch.assignee_user_id != null && Number(patch.assignee_user_id) >= 1
                ? Number(patch.assignee_user_id)
                : null;
        pushAssignment("assignee_user_id", assigneeId);
    }
    if (has("category_group_id")) {
        const groupId =
            patch.category_group_id != null && Number(patch.category_group_id) >= 1
                ? Number(patch.category_group_id)
                : null;
        pushAssignment("category_group_id", groupId);
    }
    if (has("tender_category_id")) {
        const categoryId =
            patch.tender_category_id != null && Number(patch.tender_category_id) >= 1
                ? Number(patch.tender_category_id)
                : null;
        pushAssignment("tender_category_id", categoryId);
    }
    if (has("document_media_id")) {
        const mediaId =
            patch.document_media_id != null && Number(patch.document_media_id) >= 1
                ? Number(patch.document_media_id)
                : null;
        pushAssignment("document_media_id", mediaId);
    }
    if (has("specification_links")) {
        pushAssignment(
            "specification_links",
            serializeSpecificationLinks(patch.specification_links),
        );
    }
    if (has("locked")) {
        const locked = !!patch.locked;
        pushAssignment("locked", locked ? 1 : 0);
        if (!locked) {
            // Unlock always clears the message.
            pushAssignment("lock_message", null);
        } else if (has("lock_message")) {
            pushAssignment(
                "lock_message",
                patch.lock_message != null && String(patch.lock_message).trim()
                    ? String(patch.lock_message).trim()
                    : null,
            );
        }
    } else if (has("lock_message")) {
        pushAssignment(
            "lock_message",
            patch.lock_message != null && String(patch.lock_message).trim()
                ? String(patch.lock_message).trim()
                : null,
        );
    }

    if (!assignments.length) {
        return true;
    }

    try {
        // Bun SQL tagged templates don't support dynamic column lists safely;
        // apply each trusted column with a bound value.
        for (const { column, value } of assignments) {
            await executeSQLQuery((sql) => {
                switch (column) {
                    case "hidden":
                        return sql`UPDATE GEM_TENDERS SET hidden = ${value} WHERE id = ${id}`;
                    case "eligible":
                        return sql`UPDATE GEM_TENDERS SET eligible = ${value} WHERE id = ${id}`;
                    case "probably_eligible":
                        return sql`UPDATE GEM_TENDERS SET probably_eligible = ${value} WHERE id = ${id}`;
                    case "in_scope":
                        return sql`UPDATE GEM_TENDERS SET in_scope = ${value} WHERE id = ${id}`;
                    case "ineligible":
                        return sql`UPDATE GEM_TENDERS SET ineligible = ${value} WHERE id = ${id}`;
                    case "out_of_scope":
                        return sql`UPDATE GEM_TENDERS SET out_of_scope = ${value} WHERE id = ${id}`;
                    case "requires_review":
                        return sql`UPDATE GEM_TENDERS SET requires_review = ${value} WHERE id = ${id}`;
                    case "missed":
                        return sql`UPDATE GEM_TENDERS SET missed = ${value} WHERE id = ${id}`;
                    case "unattended":
                        return sql`UPDATE GEM_TENDERS SET unattended = ${value} WHERE id = ${id}`;
                    case "is_product":
                        return sql`UPDATE GEM_TENDERS SET is_product = ${value} WHERE id = ${id}`;
                    case "is_service":
                        return sql`UPDATE GEM_TENDERS SET is_service = ${value} WHERE id = ${id}`;
                    case "filed":
                        return sql`UPDATE GEM_TENDERS SET filed = ${value} WHERE id = ${id}`;
                    case "quote":
                        return sql`UPDATE GEM_TENDERS SET quote = ${value} WHERE id = ${id}`;
                    case "buyer_phone":
                        return sql`UPDATE GEM_TENDERS SET buyer_phone = ${value} WHERE id = ${id}`;
                    case "priority":
                        return sql`UPDATE GEM_TENDERS SET priority = ${value} WHERE id = ${id}`;
                    case "priority_manual":
                        return sql`UPDATE GEM_TENDERS SET priority_manual = ${value} WHERE id = ${id}`;
                    case "stage":
                        return sql`UPDATE GEM_TENDERS SET stage = ${value} WHERE id = ${id}`;
                    case "assignee_user_id":
                        return sql`UPDATE GEM_TENDERS SET assignee_user_id = ${value} WHERE id = ${id}`;
                    case "category_group_id":
                        return sql`UPDATE GEM_TENDERS SET category_group_id = ${value} WHERE id = ${id}`;
                    case "tender_category_id":
                        return sql`UPDATE GEM_TENDERS SET tender_category_id = ${value} WHERE id = ${id}`;
                    case "document_media_id":
                        return sql`UPDATE GEM_TENDERS SET document_media_id = ${value} WHERE id = ${id}`;
                    case "specification_links":
                        return sql`UPDATE GEM_TENDERS SET specification_links = ${value} WHERE id = ${id}`;
                    case "locked":
                        return sql`UPDATE GEM_TENDERS SET locked = ${value} WHERE id = ${id}`;
                    case "lock_message":
                        return sql`UPDATE GEM_TENDERS SET lock_message = ${value} WHERE id = ${id}`;
                    default:
                        throw new Error(`updateGemTenderById: unknown column ${column}`);
                }
            });
        }
        return true;
    } catch (error) {
        logger.error(`updateGemTenderById: ${error}`);
    }
}

/** Unlock only — never touches stage, assignee, category, or quote. */
export async function unlockGemTenderById({ id }) {
    const tenderId = Number(id);
    if (!(tenderId >= 1)) {
        throw new Error("unlockGemTenderById: invalid id");
    }
    try {
        await executeSQLQuery(
            (sql) => sql`
                UPDATE GEM_TENDERS
                SET
                    locked = 0,
                    lock_message = NULL,
                    hidden = FALSE
                WHERE id = ${tenderId}
            `,
        );
        return true;
    } catch (error) {
        logger.error(`unlockGemTenderById: ${error}`);
    }
}

/**
 * Atomic claim for "Assign to me": only updates when still unassigned.
 * @returns {Promise<boolean>} true if this request claimed the tender
 */
export async function claimUnassignedGemTenderById({ id, assignee_user_id }) {
    try {
        const result = await executeSQLQuery(
            (sql) => sql`
                UPDATE GEM_TENDERS
                SET assignee_user_id = ${assignee_user_id}
                WHERE id = ${id}
                  AND assignee_user_id IS NULL
                  AND (locked IS NULL OR locked = 0)
            `,
        );
        const affected = Number(result?.affectedRows ?? result?.changes ?? 0);
        return Number.isFinite(affected) && affected > 0;
    } catch (error) {
        logger.error(`claimUnassignedGemTenderById: ${error}`);
        return false;
    }
}

export async function getGemTendersPendingEligibilityReminder({
    older_than_datetime,
}) {
    const cutoff = toDbDateTime(older_than_datetime) || older_than_datetime;
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDERS.id,
                GEM_TENDERS.tender_id,
                GEM_TENDERS.end_date_time,
                GEM_TENDERS.assignee_user_id,
                GEM_TENDERS.eligibility_reminder_sent_on,
                GEM_CATEGORY_GROUPS.name AS category_group_name,
                USERS.full_name AS assignee_full_name,
                USERS.email AS assignee_email,
                USERS.personal_email AS assignee_personal_email
            FROM GEM_TENDERS
            LEFT JOIN GEM_CATEGORY_GROUPS
                ON GEM_CATEGORY_GROUPS.id = GEM_TENDERS.category_group_id
            INNER JOIN USERS
                ON USERS.id = GEM_TENDERS.assignee_user_id
            WHERE GEM_TENDERS.assignee_user_id IS NOT NULL
              AND GEM_TENDERS.eligible = FALSE
              AND GEM_TENDERS.probably_eligible = FALSE
              AND GEM_TENDERS.in_scope = FALSE
              AND GEM_TENDERS.ineligible = FALSE
              AND GEM_TENDERS.out_of_scope = FALSE
              AND (GEM_TENDERS.locked IS NULL OR GEM_TENDERS.locked = 0)
              AND (
                    GEM_TENDERS.eligibility_reminder_sent_on IS NULL
                 OR GEM_TENDERS.eligibility_reminder_sent_on <= ${cutoff}
              )
            ORDER BY USERS.id ASC, GEM_TENDERS.end_date_time ASC, GEM_TENDERS.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTendersPendingEligibilityReminder: ${error}`);
            return [];
        });
}

export async function stampGemTenderEligibilityReminders({ ids, sent_on = null }) {
    const tenderIds = (ids || [])
        .map((id) => Number(id))
        .filter((id) => id >= 1);
    if (!tenderIds.length) {
        return;
    }

    const stampedOn = toDbDateTime(sent_on) || getIstDateTime();
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDERS
            SET eligibility_reminder_sent_on = ${stampedOn}
            WHERE id IN ${sql(tenderIds)}
        `,
    ).catch((error) => {
        logger.error(`stampGemTenderEligibilityReminders: ${error}`);
    });
}

async function lockDueTendersWithFlag({ label, flag, lock_message, selectDueIds }) {
    const dueIds = await executeSQLQuery(selectDueIds)
        .then((result) =>
            Array.from(result ?? [])
                .map((row) => Number(row.id))
                .filter((id) => id >= 1),
        )
        .catch((error) => {
            logger.error(`${label} select: ${error}`);
            return [];
        });

    if (!dueIds.length) {
        return 0;
    }

    const message = String(lock_message || "");
    const updated = await executeSQLQuery((sql) =>
        flag === "missed"
            ? sql`
                UPDATE GEM_TENDERS
                SET missed = TRUE, locked = 1, lock_message = ${message}, hidden = TRUE
                WHERE id IN ${sql(dueIds)}
                  AND (locked IS NULL OR locked = 0)
            `
            : sql`
                UPDATE GEM_TENDERS
                SET unattended = TRUE, locked = 1, lock_message = ${message}, hidden = TRUE
                WHERE id IN ${sql(dueIds)}
                  AND (locked IS NULL OR locked = 0)
            `,
    )
        .then(() => true)
        .catch((error) => {
            logger.error(`${label} update: ${error}`);
            return false;
        });

    return updated ? dueIds.length : 0;
}

/**
 * Past due + assignee + not marked ineligible / out of scope → missed + locked.
 * Covers both eligible and still-undecided tenders. Never touches stage or assignee.
 * Tenders already flagged missed/unattended are skipped, so an admin unlock sticks.
 */
export async function markMissedGemTenders({ as_of_datetime = null, lock_message }) {
    const cutoff = toDbDateTime(as_of_datetime) || getIstDateTime();
    return await lockDueTendersWithFlag({
        label: "markMissedGemTenders",
        flag: "missed",
        lock_message,
        selectDueIds: (sql) => sql`
            SELECT id
            FROM GEM_TENDERS
            WHERE assignee_user_id IS NOT NULL
              AND (locked IS NULL OR locked = 0)
              AND missed = FALSE
              AND unattended = FALSE
              AND ineligible = FALSE
              AND out_of_scope = FALSE
              AND (stage IS NULL OR stage <> ${GEM_TENDER_STAGES.FILED})
              AND end_date_time IS NOT NULL
              AND end_date_time < ${cutoff}
        `,
    });
}

/**
 * Past due + no assignee + no eligibility decision → unattended + locked.
 * Never touches stage or assignee.
 */
export async function markUnattendedGemTenders({ as_of_datetime = null, lock_message }) {
    const cutoff = toDbDateTime(as_of_datetime) || getIstDateTime();
    return await lockDueTendersWithFlag({
        label: "markUnattendedGemTenders",
        flag: "unattended",
        lock_message,
        selectDueIds: (sql) => sql`
            SELECT id
            FROM GEM_TENDERS
            WHERE assignee_user_id IS NULL
              AND (locked IS NULL OR locked = 0)
              AND missed = FALSE
              AND unattended = FALSE
              AND eligible = FALSE
              AND probably_eligible = FALSE
              AND in_scope = FALSE
              AND ineligible = FALSE
              AND out_of_scope = FALSE
              AND (requires_review IS NULL OR requires_review = 0)
              AND end_date_time IS NOT NULL
              AND end_date_time < ${cutoff}
        `,
    });
}

/** Ids the auto-priority scorer may rewrite (manual P-levels stay put). */
export async function getGemTenderIdsForPriorityAssign() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id
            FROM GEM_TENDERS
            WHERE priority_manual IS NULL
               OR priority_manual = 0
            ORDER BY id ASC
        `,
    )
        .then((rows) =>
            (rows || [])
                .map((row) => Number(row.id))
                .filter((id) => id >= 1),
        )
        .catch((error) => {
            logger.error(`getGemTenderIdsForPriorityAssign: ${error}`);
            return [];
        });
}

/** Scoring fields for a batch of tenders. */
export async function getGemTendersForPriorityAssignByIds({ ids }) {
    const tenderIds = (ids || []).map(Number).filter((id) => id >= 1);
    if (!tenderIds.length) return [];

    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                id,
                priority,
                priority_manual,
                eligible,
                probably_eligible,
                requires_review,
                end_date_time,
                location,
                ministry,
                department,
                organization,
                office,
                buyer_name,
                extracted_text
            FROM GEM_TENDERS
            WHERE id IN ${sql(tenderIds)}
        `,
    )
        .then((rows) => rows || [])
        .catch((error) => {
            logger.error(`getGemTendersForPriorityAssignByIds: ${error}`);
            return [];
        });
}

/** Write an auto-assigned priority. Skips rows a person already locked. */
export async function updateGemTenderAutoPriorityById({ id, priority }) {
    const tenderId = Number(id);
    const nextPriority = String(priority || "p5").toLowerCase();
    if (!(tenderId >= 1)) {
        throw new Error("updateGemTenderAutoPriorityById: invalid id");
    }
    try {
        await executeSQLQuery(
            (sql) => sql`
                UPDATE GEM_TENDERS
                SET priority = ${nextPriority}
                WHERE id = ${tenderId}
                  AND (priority_manual IS NULL OR priority_manual = 0)
            `,
        );
        return true;
    } catch (error) {
        logger.error(`updateGemTenderAutoPriorityById: ${error}`);
    }
}
