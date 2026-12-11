import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createCrmCountry({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO CRM_COUNTRIES ${sql({ name }, "name")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createCrmCountry: ${error}`);
        });
}

export async function updateCrmCountryById({ id, name, active }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE CRM_COUNTRIES
            SET
                name = ${name},
                active = ${!!active}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateCrmCountryById: ${error}`);
    });
}

export async function getCrmCountryById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM CRM_COUNTRIES WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmCountryById: ${error}`);
            return null;
        });
}

export async function getCrmCountryByName({ name }) {
    const normalized = String(name || "").trim().toLowerCase();
    if (!normalized) {
        return null;
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_COUNTRIES
            WHERE LOWER(name) = ${normalized}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmCountryByName: ${error}`);
            return null;
        });
}

export async function getAllCrmCountries({ active_only = false } = {}) {
    if (active_only) {
        return await executeSQLQuery(
            (sql) => sql`
                SELECT *
                FROM CRM_COUNTRIES
                WHERE active = TRUE
                ORDER BY name ASC, id ASC
            `,
        )
            .then((result) => Array.from(result ?? []))
            .catch((error) => {
                logger.error(`getAllCrmCountries: ${error}`);
                return [];
            });
    }

    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_COUNTRIES
            ORDER BY active DESC, name ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllCrmCountries: ${error}`);
            return [];
        });
}
