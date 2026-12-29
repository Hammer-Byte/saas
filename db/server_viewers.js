import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createServerViewer({ server_id, user_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO SERVER_VIEWERS ${sql(
                {
                    server_id,
                    user_id,
                },
                "server_id",
                "user_id",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createServerViewer: ${error}`);
        });
}

export async function getServerViewerByServerIdAndUserId({ server_id, user_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT SERVER_VIEWERS.*
            FROM SERVER_VIEWERS
            WHERE SERVER_VIEWERS.server_id = ${server_id}
              AND SERVER_VIEWERS.user_id = ${user_id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getServerViewerByServerIdAndUserId: ${error}`);
            return null;
        });
}

export async function getAllServerViewersByServerId({ server_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SERVER_VIEWERS.*,
                USERS.full_name AS user_full_name,
                USERS.email AS user_email
            FROM SERVER_VIEWERS
            INNER JOIN USERS ON USERS.id = SERVER_VIEWERS.user_id
            WHERE SERVER_VIEWERS.server_id = ${server_id}
            ORDER BY USERS.full_name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllServerViewersByServerId: ${error}`);
            return [];
        });
}

export async function getAllServerViewersByServerIds({ server_ids }) {
    if (!server_ids?.length) return [];
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                SERVER_VIEWERS.*,
                USERS.full_name AS user_full_name,
                USERS.email AS user_email
            FROM SERVER_VIEWERS
            INNER JOIN USERS ON USERS.id = SERVER_VIEWERS.user_id
            WHERE SERVER_VIEWERS.server_id IN ${sql(server_ids)}
            ORDER BY USERS.full_name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllServerViewersByServerIds: ${error}`);
            return [];
        });
}

export async function deleteServerViewersByServerId({ server_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM SERVER_VIEWERS
            WHERE server_id = ${server_id}
        `,
    ).catch((error) => {
        logger.error(`deleteServerViewersByServerId: ${error}`);
    });
}

export async function replaceServerViewers({ server_id, user_ids }) {
    const ids = Array.isArray(user_ids)
        ? [...new Set(user_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0))]
        : [];
    await deleteServerViewersByServerId({ server_id });
    for (const user_id of ids) {
        await createServerViewer({ server_id, user_id });
    }
    return ids;
}

export async function userCanViewServer({ server_id, user_id }) {
    const row = await getServerViewerByServerIdAndUserId({ server_id, user_id });
    return Boolean(row);
}
