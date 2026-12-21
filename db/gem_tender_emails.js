import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemTenderEmail({
    gem_tender_id,
    sent_by,
    smtp_account_id,
    from_email,
    to_emails,
    cc_emails = null,
    subject,
    body_html,
    message_id = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_EMAILS ${sql(
                {
                    gem_tender_id,
                    sent_by,
                    smtp_account_id,
                    from_email,
                    to_emails,
                    cc_emails,
                    subject,
                    body_html,
                    message_id: message_id ? String(message_id).slice(0, 255) : null,
                },
                "gem_tender_id",
                "sent_by",
                "smtp_account_id",
                "from_email",
                "to_emails",
                "cc_emails",
                "subject",
                "body_html",
                "message_id",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderEmail: ${error}`);
        });
}

/** History list; bodies are left out and loaded on demand. */
export async function getAllGemTenderEmailsByTenderId({ gem_tender_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_EMAILS.id,
                GEM_TENDER_EMAILS.gem_tender_id,
                GEM_TENDER_EMAILS.from_email,
                GEM_TENDER_EMAILS.to_emails,
                GEM_TENDER_EMAILS.cc_emails,
                GEM_TENDER_EMAILS.subject,
                GEM_TENDER_EMAILS.sent_on,
                USERS.full_name AS sent_by_name
            FROM GEM_TENDER_EMAILS
            LEFT JOIN USERS ON USERS.id = GEM_TENDER_EMAILS.sent_by
            WHERE GEM_TENDER_EMAILS.gem_tender_id = ${gem_tender_id}
            ORDER BY GEM_TENDER_EMAILS.id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderEmailsByTenderId: ${error}`);
            return [];
        });
}

export async function getGemTenderEmailById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_EMAILS.*,
                USERS.full_name AS sent_by_name
            FROM GEM_TENDER_EMAILS
            LEFT JOIN USERS ON USERS.id = GEM_TENDER_EMAILS.sent_by
            WHERE GEM_TENDER_EMAILS.id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderEmailById: ${error}`);
            return null;
        });
}
