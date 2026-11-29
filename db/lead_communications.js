import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createLeadCommunication({
    lead_id,
    channel,
    to_address,
    from_address = null,
    subject = null,
    body,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO LEAD_COMMUNICATIONS ${sql(
                {
                    lead_id,
                    channel,
                    to_address,
                    from_address,
                    subject,
                    body,
                },
                "lead_id",
                "channel",
                "to_address",
                "from_address",
                "subject",
                "body",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createLeadCommunication: ${error}`);
        });
}

export async function createLeadCommunicationAttachment({
    communication_id,
    media_id,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO LEAD_COMMUNICATION_ATTACHMENTS ${sql(
                { communication_id, media_id },
                "communication_id",
                "media_id",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createLeadCommunicationAttachment: ${error}`);
        });
}

export async function getLeadCommunicationById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM LEAD_COMMUNICATIONS
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getLeadCommunicationById: ${error}`);
            return null;
        });
}

export async function getLeadCommunicationsByLeadId({ lead_id, channel = null }) {
    if (channel) {
        return await executeSQLQuery(
            (sql) => sql`
                SELECT *
                FROM LEAD_COMMUNICATIONS
                WHERE lead_id = ${lead_id}
                  AND channel = ${channel}
                ORDER BY created_on DESC, id DESC
            `,
        )
            .then((result) => Array.from(result ?? []))
            .catch((error) => {
                logger.error(`getLeadCommunicationsByLeadId: ${error}`);
                return [];
            });
    }

    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM LEAD_COMMUNICATIONS
            WHERE lead_id = ${lead_id}
            ORDER BY created_on DESC, id DESC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getLeadCommunicationsByLeadId: ${error}`);
            return [];
        });
}

export async function getLeadCommunicationAttachmentsByCommunicationIds({
    communication_ids,
}) {
    const ids = (communication_ids || [])
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0);
    if (!ids.length) {
        return [];
    }

    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                LEAD_COMMUNICATION_ATTACHMENTS.*,
                MEDIA.name AS attachment_name,
                MEDIA.file AS attachment_file
            FROM LEAD_COMMUNICATION_ATTACHMENTS
            INNER JOIN MEDIA ON MEDIA.id = LEAD_COMMUNICATION_ATTACHMENTS.media_id
            WHERE LEAD_COMMUNICATION_ATTACHMENTS.communication_id IN ${sql(ids)}
            ORDER BY LEAD_COMMUNICATION_ATTACHMENTS.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(
                `getLeadCommunicationAttachmentsByCommunicationIds: ${error}`,
            );
            return [];
        });
}
