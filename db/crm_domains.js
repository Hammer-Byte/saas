import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createCrmDomain({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO CRM_DOMAINS ${sql({ name }, "name")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createCrmDomain: ${error}`);
        });
}

export async function updateCrmDomainById({ id, name, active }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE CRM_DOMAINS
            SET
                name = ${name},
                active = ${!!active}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateCrmDomainById: ${error}`);
    });
}

export async function getCrmDomainById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM CRM_DOMAINS WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmDomainById: ${error}`);
            return null;
        });
}

export async function getCrmDomainByName({ name }) {
    const normalized = String(name || "").trim().toLowerCase();
    if (!normalized) {
        return null;
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_DOMAINS
            WHERE LOWER(name) = ${normalized}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmDomainByName: ${error}`);
            return null;
        });
}

export async function getAllCrmDomains({ active_only = false } = {}) {
    if (active_only) {
        return await executeSQLQuery(
            (sql) => sql`
                SELECT *
                FROM CRM_DOMAINS
                WHERE active = TRUE
                ORDER BY name ASC, id ASC
            `,
        )
            .then((result) => Array.from(result ?? []))
            .catch((error) => {
                logger.error(`getAllCrmDomains: ${error}`);
                return [];
            });
    }

    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_DOMAINS
            ORDER BY active DESC, name ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllCrmDomains: ${error}`);
            return [];
        });
}
