import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createCrmState({ country_id, name }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO CRM_STATES ${sql({ country_id, name }, "country_id", "name")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createCrmState: ${error}`);
        });
}

export async function updateCrmStateById({ id, name, active }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE CRM_STATES
            SET
                name = ${name},
                active = ${!!active}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateCrmStateById: ${error}`);
    });
}

export async function getCrmStateById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM CRM_STATES WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmStateById: ${error}`);
            return null;
        });
}

export async function getCrmStateByCountryAndName({ country_id, name }) {
    const normalized = String(name || "").trim().toLowerCase();
    if (!normalized || !(Number(country_id) > 0)) {
        return null;
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_STATES
            WHERE country_id = ${country_id}
              AND LOWER(name) = ${normalized}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getCrmStateByCountryAndName: ${error}`);
            return null;
        });
}

export async function getCrmStatesByCountryId({
    country_id,
    active_only = false,
} = {}) {
    if (!(Number(country_id) > 0)) {
        return [];
    }

    if (active_only) {
        return await executeSQLQuery(
            (sql) => sql`
                SELECT *
                FROM CRM_STATES
                WHERE country_id = ${country_id}
                  AND active = TRUE
                ORDER BY name ASC, id ASC
            `,
        )
            .then((result) => Array.from(result ?? []))
            .catch((error) => {
                logger.error(`getCrmStatesByCountryId: ${error}`);
                return [];
            });
    }

    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM CRM_STATES
            WHERE country_id = ${country_id}
            ORDER BY active DESC, name ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getCrmStatesByCountryId: ${error}`);
            return [];
        });
}

export async function getAllCrmStates({ active_only = false } = {}) {
    if (active_only) {
        return await executeSQLQuery(
            (sql) => sql`
                SELECT CRM_STATES.*, CRM_COUNTRIES.name AS country_name
                FROM CRM_STATES
                INNER JOIN CRM_COUNTRIES ON CRM_COUNTRIES.id = CRM_STATES.country_id
                WHERE CRM_STATES.active = TRUE
                  AND CRM_COUNTRIES.active = TRUE
                ORDER BY CRM_COUNTRIES.name ASC, CRM_STATES.name ASC, CRM_STATES.id ASC
            `,
        )
            .then((result) => Array.from(result ?? []))
            .catch((error) => {
                logger.error(`getAllCrmStates: ${error}`);
                return [];
            });
    }

    return await executeSQLQuery(
        (sql) => sql`
            SELECT CRM_STATES.*, CRM_COUNTRIES.name AS country_name
            FROM CRM_STATES
            INNER JOIN CRM_COUNTRIES ON CRM_COUNTRIES.id = CRM_STATES.country_id
            ORDER BY CRM_COUNTRIES.name ASC, CRM_STATES.active DESC, CRM_STATES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllCrmStates: ${error}`);
            return [];
        });
}
