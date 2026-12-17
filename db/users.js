import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";
import { toDbDateTime } from "../libs/date.js";

export async function createUser({
    full_name,
    email,
    personal_email,
    phone,
    login_method = "otp",
    login_email = "professional",
    password_hash = null,
    hourly_rate = null,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO USERS ${sql(
                {
                    full_name,
                    email,
                    personal_email,
                    phone,
                    login_method,
                    login_email,
                    password_hash,
                    hourly_rate,
                },
                "full_name",
                "email",
                "personal_email",
                "phone",
                "login_method",
                "login_email",
                "password_hash",
                "hourly_rate",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createUser: ${error}`);
        });
}

export async function updateUserById({
    id,
    full_name,
    email,
    personal_email,
    phone,
    login_method,
    login_email,
    password_hash = null,
    hourly_rate = null,
    update_password = false,
}) {
    if (update_password) {
        await executeSQLQuery(
            (sql) => sql`
                UPDATE USERS
                SET
                    full_name = ${full_name},
                    email = ${email},
                    personal_email = ${personal_email},
                    phone = ${phone},
                    login_method = ${login_method},
                    login_email = ${login_email},
                    password_hash = ${password_hash},
                    hourly_rate = ${hourly_rate}
                WHERE id = ${id}
            `,
        ).catch((error) => {
            logger.error(`updateUserById: ${error}`);
        });
        return;
    }

    await executeSQLQuery(
        (sql) => sql`
            UPDATE USERS
            SET
                full_name = ${full_name},
                email = ${email},
                personal_email = ${personal_email},
                phone = ${phone},
                login_method = ${login_method},
                login_email = ${login_email},
                hourly_rate = ${hourly_rate}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateUserById: ${error}`);
    });
}

export async function deleteUserById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM USERS WHERE id = ${id}`).catch((error) => {
        logger.error(`deleteUserById: ${error}`);
    });
}

export async function updateUserLoginActiveById({ id, login_active }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE USERS
            SET login_active = ${login_active}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateUserLoginActiveById: ${error}`);
    });
}

export async function updateUserLastLoginById({ id, last_login }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE USERS
            SET last_login = ${toDbDateTime(last_login)}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateUserLastLoginById: ${error}`);
    });
}

export async function getUserByEmail({ email }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM USERS
            WHERE email = ${email}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserByEmail: ${error}`);
            return null;
        });
}

export async function getUserByPersonalEmail({ personal_email }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM USERS
            WHERE personal_email = ${personal_email}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserByPersonalEmail: ${error}`);
            return null;
        });
}

/** Resolve a user by the email they typed at login, respecting login_email. */
export async function getUserForLogin({ email }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM USERS
            WHERE (
                    login_email = 'professional'
                    AND email = ${email}
                )
                OR (
                    login_email = 'personal'
                    AND personal_email = ${email}
                )
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserForLogin: ${error}`);
            return null;
        });
}

export async function getUserById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM USERS
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserById: ${error}`);
            return null;
        });
}

export async function getAllUsers() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                id,
                full_name,
                email,
                personal_email,
                phone,
                login_method,
                login_email,
                hourly_rate,
                login_active,
                last_login,
                super_admin,
                created_on,
                updated_at
            FROM USERS
            ORDER BY
                login_active DESC,
                hourly_rate DESC,
                last_login DESC,
                id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllUsers: ${error}`);
            return [];
        });
}

/** Users with Allow login enabled — for assignee / picker dropdowns. */
export async function getLoginActiveUsers() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                id,
                full_name,
                email,
                personal_email,
                phone,
                login_method,
                login_email,
                hourly_rate,
                login_active,
                last_login,
                super_admin,
                created_on,
                updated_at
            FROM USERS
            WHERE login_active = TRUE
            ORDER BY
                hourly_rate DESC,
                last_login DESC,
                id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getLoginActiveUsers: ${error}`);
            return [];
        });
}

export async function getAllSuperAdminUsers() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                id,
                full_name,
                email,
                personal_email,
                phone,
                login_method,
                hourly_rate,
                super_admin,
                created_on,
                updated_at
            FROM USERS
            WHERE super_admin = TRUE
            ORDER BY id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllSuperAdminUsers: ${error}`);
            return [];
        });
}

export async function getAllAdminUsers() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT DISTINCT
                USERS.id,
                USERS.full_name,
                USERS.email,
                USERS.personal_email,
                USERS.phone,
                USERS.login_method,
                USERS.hourly_rate,
                USERS.super_admin,
                USERS.created_on,
                USERS.updated_at
            FROM USERS
            LEFT JOIN USER_ROLES ON USER_ROLES.user_id = USERS.id
            LEFT JOIN ROLES ON ROLES.id = USER_ROLES.role_id
            WHERE USERS.super_admin = TRUE
               OR ROLES.title = 'ADMIN'
            ORDER BY USERS.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllAdminUsers: ${error}`);
            return [];
        });
}
