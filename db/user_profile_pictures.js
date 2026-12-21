import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getUserProfilePictureByUserId({ user_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT id, user_id, media_id
            FROM USER_PROFILE_PICTURES
            WHERE user_id = ${user_id}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getUserProfilePictureByUserId: ${error}`);
            return null;
        });
}

export async function upsertUserProfilePicture({ user_id, media_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO USER_PROFILE_PICTURES ${sql({ user_id, media_id }, "user_id", "media_id")}
            ON DUPLICATE KEY UPDATE media_id = ${media_id}
        `,
    ).catch((error) => {
        logger.error(`upsertUserProfilePicture: ${error}`);
    });
}

export async function deleteUserProfilePictureByUserId({ user_id }) {
    await executeSQLQuery(
        (sql) => sql`DELETE FROM USER_PROFILE_PICTURES WHERE user_id = ${user_id}`,
    ).catch((error) => {
        logger.error(`deleteUserProfilePictureByUserId: ${error}`);
    });
}
