import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemTenderContact({
    gem_tender_id,
    name = null,
    designation = null,
    email = null,
    phone = null,
    source = "manual",
    created_by = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_CONTACTS (gem_tender_id, name, designation, email, phone, source, created_by)
            VALUES (${gem_tender_id}, ${name}, ${designation}, ${email}, ${phone}, ${source}, ${created_by})
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemTenderContact: ${error}`);
        });
}

export async function getAllGemTenderContactsByTenderId({ gem_tender_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_CONTACTS.*,
                USERS.full_name AS created_by_full_name
            FROM GEM_TENDER_CONTACTS
            LEFT JOIN USERS ON USERS.id = GEM_TENDER_CONTACTS.created_by
            WHERE GEM_TENDER_CONTACTS.gem_tender_id = ${gem_tender_id}
            ORDER BY GEM_TENDER_CONTACTS.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemTenderContactsByTenderId: ${error}`);
            return [];
        });
}

export async function getGemTenderContactById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT * FROM GEM_TENDER_CONTACTS WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderContactById: ${error}`);
            return null;
        });
}

export async function deleteGemTenderContactById({ id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_CONTACTS WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemTenderContactById: ${error}`);
    });
}
