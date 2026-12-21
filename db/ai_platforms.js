import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function getAllAiPlatforms() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM AI_PLATFORMS
            ORDER BY id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllAiPlatforms: ${error}`);
            return [];
        });
}

export async function getAiPlatformBySlug({ slug }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM AI_PLATFORMS
            WHERE slug = ${slug}
            LIMIT 1
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getAiPlatformBySlug: ${error}`);
            return null;
        });
}

/** `api_key` undefined keeps the saved key; null clears it; a string replaces it. */
export async function updateAiPlatformBySlug({
    slug,
    api_key,
    base_url,
    models,
    enabled,
    updated_by = null,
}) {
    const updatedBy = updated_by != null && Number(updated_by) >= 1 ? Number(updated_by) : null;
    await executeSQLQuery((sql) => {
        if (api_key === undefined) {
            return sql`
                UPDATE AI_PLATFORMS
                SET
                    base_url = ${base_url},
                    models = ${models},
                    enabled = ${enabled ? 1 : 0},
                    updated_by = ${updatedBy}
                WHERE slug = ${slug}
            `;
        }
        return sql`
            UPDATE AI_PLATFORMS
            SET
                api_key = ${api_key},
                base_url = ${base_url},
                models = ${models},
                enabled = ${enabled ? 1 : 0},
                updated_by = ${updatedBy}
            WHERE slug = ${slug}
        `;
    }).catch((error) => {
        logger.error(`updateAiPlatformBySlug: ${error}`);
    });
}
