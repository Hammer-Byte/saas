import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createUserSmtpAccount({
    user_id,
    label,
    host,
    port,
    secure,
    username,
    password_encrypted,
    from_name,
    from_email,
    is_default,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO USER_SMTP_ACCOUNTS ${sql(
                {
                    user_id,
                    label,
                    host,
                    port,
                    secure,
                    username,
                    password_encrypted,
                    from_name,
                    from_email,
                    is_default,
                },
                "user_id",
                "label",
                "host",
                "port",
                "secure",
                "username",
                "password_encrypted",
                "from_name",
                "from_email",
                "is_default",
            )}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createUserSmtpAccount: ${error}`);
        });
}

export async function getAllUserSmtpAccountsByUserId({ user_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                id, user_id, label, host, port, secure, username,
                from_name, from_email, is_default,
                last_tested_at, last_test_ok, created_on, updated_at
            FROM USER_SMTP_ACCOUNTS
            WHERE user_id = ${user_id}
            ORDER BY is_default DESC, label ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllUserSmtpAccountsByUserId: ${error}`);
            return [];
        });
}

export async function getUserSmtpAccountById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM USER_SMTP_ACCOUNTS WHERE id = ${id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserSmtpAccountById: ${error}`);
            return null;
        });
}

export async function getUserSmtpAccountByUserIdAndLabel({ user_id, label }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id FROM USER_SMTP_ACCOUNTS
            WHERE user_id = ${user_id} AND label = ${label}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserSmtpAccountByUserIdAndLabel: ${error}`);
            return null;
        });
}

export async function updateUserSmtpAccountById({
    id,
    label,
    host,
    port,
    secure,
    username,
    password_encrypted = null,
    from_name,
    from_email,
}) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE USER_SMTP_ACCOUNTS
            SET
                label = ${label},
                host = ${host},
                port = ${port},
                secure = ${secure},
                username = ${username},
                password_encrypted = COALESCE(${password_encrypted}, password_encrypted),
                from_name = ${from_name},
                from_email = ${from_email}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateUserSmtpAccountById: ${error}`);
    });
}

export async function updateUserSmtpAccountTestResultById({ id, last_test_ok }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE USER_SMTP_ACCOUNTS
            SET last_tested_at = NOW(), last_test_ok = ${last_test_ok}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateUserSmtpAccountTestResultById: ${error}`);
    });
}

export async function updateUserSmtpAccountDefaultByUserIdAndId({ user_id, id }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE USER_SMTP_ACCOUNTS
            SET is_default = (id = ${id})
            WHERE user_id = ${user_id}
        `,
    ).catch((error) => {
        logger.error(`updateUserSmtpAccountDefaultByUserIdAndId: ${error}`);
    });
}

export async function deleteUserSmtpAccountById({ id }) {
    await executeSQLQuery(
        (sql) => sql`DELETE FROM USER_SMTP_ACCOUNTS WHERE id = ${id}`,
    ).catch((error) => {
        logger.error(`deleteUserSmtpAccountById: ${error}`);
    });
}
