import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getUserNotificationPreferencesByUserId({ user_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                id,
                user_id,
                event_key,
                enabled,
                use_professional,
                use_personal,
                created_on,
                updated_at
            FROM USER_NOTIFICATION_PREFERENCES
            WHERE user_id = ${user_id}
            ORDER BY event_key ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getUserNotificationPreferencesByUserId: ${error}`);
            return [];
        });
}

export async function upsertUserNotificationPreference({
    user_id,
    event_key,
    enabled,
    use_professional,
    use_personal,
}) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO USER_NOTIFICATION_PREFERENCES ${sql(
                {
                    user_id,
                    event_key,
                    enabled,
                    use_professional,
                    use_personal,
                },
                "user_id",
                "event_key",
                "enabled",
                "use_professional",
                "use_personal",
            )}
            ON DUPLICATE KEY UPDATE
                enabled = ${enabled},
                use_professional = ${use_professional},
                use_personal = ${use_personal}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`upsertUserNotificationPreference: ${error}`);
        });
}

export async function upsertUserNotificationPreferencesBatch({ user_id, preferences }) {
    const list = Array.isArray(preferences) ? preferences : [];
    for (const pref of list) {
        await upsertUserNotificationPreference({
            user_id,
            event_key: pref.event_key,
            enabled: !!pref.enabled,
            use_professional: !!pref.use_professional,
            use_personal: !!pref.use_personal,
        });
    }
}
