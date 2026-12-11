import { logger } from "@hammerbyte/utils";
import { executeSQLQuery } from "../libs/db.js";

export async function createGemAssistant({ name }) {
    return await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_ASSISTANTS ${sql({ name }, "name")}
        `,
    )
        .then((result) => result.lastInsertRowid)
        .catch((error) => {
            logger.error(`createGemAssistant: ${error}`);
        });
}

export async function updateGemAssistantById({ id, name }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_ASSISTANTS
            SET name = ${name}
            WHERE id = ${id}
        `,
    ).catch((error) => {
        logger.error(`updateGemAssistantById: ${error}`);
    });
}

export async function deleteGemAssistantById({ id }) {
    await executeSQLQuery((sql) => sql`DELETE FROM GEM_ASSISTANTS WHERE id = ${id}`).catch(
        (error) => {
            logger.error(`deleteGemAssistantById: ${error}`);
        },
    );
}

export async function getGemAssistantById({ id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_ASSISTANTS
            WHERE id = ${id}
        `,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemAssistantById: ${error}`);
            return null;
        });
}

export async function getAllGemAssistants() {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT *
            FROM GEM_ASSISTANTS
            ORDER BY name ASC, id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllGemAssistants: ${error}`);
            return [];
        });
}

export async function getGemAssistantCategoryLinksByAssistantId({ assistant_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_ASSISTANT_CATEGORIES.assistant_id,
                GEM_ASSISTANT_CATEGORIES.tender_category_id,
                GEM_TENDER_CATEGORIES.name AS tender_category_name
            FROM GEM_ASSISTANT_CATEGORIES
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_ASSISTANT_CATEGORIES.tender_category_id
            WHERE GEM_ASSISTANT_CATEGORIES.assistant_id = ${assistant_id}
            ORDER BY GEM_TENDER_CATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemAssistantCategoryLinksByAssistantId: ${error}`);
            return [];
        });
}

export async function getGemAssistantCategoryLinksByAssistantIds({ assistant_ids }) {
    if (!assistant_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_ASSISTANT_CATEGORIES.assistant_id,
                GEM_ASSISTANT_CATEGORIES.tender_category_id,
                GEM_TENDER_CATEGORIES.name AS tender_category_name
            FROM GEM_ASSISTANT_CATEGORIES
            INNER JOIN GEM_TENDER_CATEGORIES
                ON GEM_TENDER_CATEGORIES.id = GEM_ASSISTANT_CATEGORIES.tender_category_id
            WHERE GEM_ASSISTANT_CATEGORIES.assistant_id IN ${sql(assistant_ids)}
            ORDER BY GEM_TENDER_CATEGORIES.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemAssistantCategoryLinksByAssistantIds: ${error}`);
            return [];
        });
}

export async function deleteGemAssistantCategoriesByAssistantId({ assistant_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_ASSISTANT_CATEGORIES
            WHERE assistant_id = ${assistant_id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemAssistantCategoriesByAssistantId: ${error}`);
    });
}

export async function createGemAssistantCategoryLink({ assistant_id, tender_category_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_ASSISTANT_CATEGORIES ${sql(
                { assistant_id, tender_category_id },
                "assistant_id",
                "tender_category_id",
            )}
        `,
    ).catch((error) => {
        logger.error(`createGemAssistantCategoryLink: ${error}`);
    });
}

export async function replaceGemAssistantCategories({ assistant_id, tender_category_ids }) {
    await deleteGemAssistantCategoriesByAssistantId({ assistant_id });
    const ids = [...new Set((tender_category_ids || []).map(Number).filter((id) => id >= 1))];
    for (const tender_category_id of ids) {
        await createGemAssistantCategoryLink({ assistant_id, tender_category_id });
    }
}

export async function getGemAssistantsByTenderCategoryId({ tender_category_id }) {
    if (!(Number(tender_category_id) >= 1)) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT GEM_ASSISTANTS.*
            FROM GEM_ASSISTANTS
            INNER JOIN GEM_ASSISTANT_CATEGORIES
                ON GEM_ASSISTANT_CATEGORIES.assistant_id = GEM_ASSISTANTS.id
            WHERE GEM_ASSISTANT_CATEGORIES.tender_category_id = ${tender_category_id}
            ORDER BY GEM_ASSISTANTS.name ASC, GEM_ASSISTANTS.id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemAssistantsByTenderCategoryId: ${error}`);
            return [];
        });
}

export async function getGemAssistantIdsMappedToCategory({
    assistant_ids,
    tender_category_id,
}) {
    const ids = [...new Set((assistant_ids || []).map(Number).filter((id) => id >= 1))];
    if (!ids.length || !(Number(tender_category_id) >= 1)) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT DISTINCT assistant_id
            FROM GEM_ASSISTANT_CATEGORIES
            WHERE tender_category_id = ${tender_category_id}
              AND assistant_id IN ${sql(ids)}
        `,
    )
        .then((result) =>
            Array.from(result ?? [])
                .map((row) => Number(row.assistant_id))
                .filter((id) => id >= 1),
        )
        .catch((error) => {
            logger.error(`getGemAssistantIdsMappedToCategory: ${error}`);
            return [];
        });
}

export async function getGemTenderAssistantsByTenderId({ gem_tender_id }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_ASSISTANTS.gem_tender_id,
                GEM_TENDER_ASSISTANTS.assistant_id,
                GEM_ASSISTANTS.name AS assistant_name
            FROM GEM_TENDER_ASSISTANTS
            INNER JOIN GEM_ASSISTANTS
                ON GEM_ASSISTANTS.id = GEM_TENDER_ASSISTANTS.assistant_id
            WHERE GEM_TENDER_ASSISTANTS.gem_tender_id = ${gem_tender_id}
            ORDER BY GEM_ASSISTANTS.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTenderAssistantsByTenderId: ${error}`);
            return [];
        });
}

export async function getGemTenderAssistantsByTenderIds({ tender_ids }) {
    if (!tender_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_TENDER_ASSISTANTS.gem_tender_id,
                GEM_TENDER_ASSISTANTS.assistant_id,
                GEM_ASSISTANTS.name AS assistant_name
            FROM GEM_TENDER_ASSISTANTS
            INNER JOIN GEM_ASSISTANTS
                ON GEM_ASSISTANTS.id = GEM_TENDER_ASSISTANTS.assistant_id
            WHERE GEM_TENDER_ASSISTANTS.gem_tender_id IN ${sql(tender_ids)}
            ORDER BY GEM_ASSISTANTS.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemTenderAssistantsByTenderIds: ${error}`);
            return [];
        });
}

export async function deleteGemTenderAssistantsByTenderId({ gem_tender_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_ASSISTANTS
            WHERE gem_tender_id = ${gem_tender_id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemTenderAssistantsByTenderId: ${error}`);
    });
}

export async function createGemTenderAssistantLink({ gem_tender_id, assistant_id }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_ASSISTANTS ${sql(
                { gem_tender_id, assistant_id },
                "gem_tender_id",
                "assistant_id",
            )}
        `,
    ).catch((error) => {
        logger.error(`createGemTenderAssistantLink: ${error}`);
    });
}

export async function replaceGemTenderAssistants({ gem_tender_id, assistant_ids }) {
    await deleteGemTenderAssistantsByTenderId({ gem_tender_id });
    const ids = [...new Set((assistant_ids || []).map(Number).filter((id) => id >= 1))];
    for (const assistant_id of ids) {
        await createGemTenderAssistantLink({ gem_tender_id, assistant_id });
    }
}

export async function pruneGemTenderAssistantsNotInCategory({
    gem_tender_id,
    tender_category_id,
}) {
    if (!(Number(gem_tender_id) >= 1)) {
        return;
    }
    if (!(Number(tender_category_id) >= 1)) {
        await deleteGemTenderAssistantsByTenderId({ gem_tender_id });
        return;
    }
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_TENDER_ASSISTANTS
            WHERE gem_tender_id = ${gem_tender_id}
              AND assistant_id NOT IN (
                    SELECT assistant_id
                    FROM GEM_ASSISTANT_CATEGORIES
                    WHERE tender_category_id = ${tender_category_id}
              )
        `,
    ).catch((error) => {
        logger.error(`pruneGemTenderAssistantsNotInCategory: ${error}`);
    });
}

export async function deleteGemAssistantCategoriesByCategoryId({ tender_category_id }) {
    await executeSQLQuery(
        (sql) => sql`
            DELETE FROM GEM_ASSISTANT_CATEGORIES
            WHERE tender_category_id = ${tender_category_id}
        `,
    ).catch((error) => {
        logger.error(`deleteGemAssistantCategoriesByCategoryId: ${error}`);
    });
}

export async function replaceGemCategoryAssistants({ tender_category_id, assistant_ids }) {
    await deleteGemAssistantCategoriesByCategoryId({ tender_category_id });
    const ids = [...new Set((assistant_ids || []).map(Number).filter((id) => id >= 1))];
    for (const assistant_id of ids) {
        await createGemAssistantCategoryLink({ assistant_id, tender_category_id });
    }
}

export async function getGemAssistantCategoryLinksByCategoryIds({ category_ids }) {
    if (!category_ids?.length) {
        return [];
    }
    return await executeSQLQuery(
        (sql) => sql`
            SELECT
                GEM_ASSISTANT_CATEGORIES.assistant_id,
                GEM_ASSISTANT_CATEGORIES.tender_category_id,
                GEM_ASSISTANTS.name AS assistant_name
            FROM GEM_ASSISTANT_CATEGORIES
            INNER JOIN GEM_ASSISTANTS
                ON GEM_ASSISTANTS.id = GEM_ASSISTANT_CATEGORIES.assistant_id
            WHERE GEM_ASSISTANT_CATEGORIES.tender_category_id IN ${sql(category_ids)}
            ORDER BY GEM_ASSISTANTS.name ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getGemAssistantCategoryLinksByCategoryIds: ${error}`);
            return [];
        });
}

/** Attach assistant_ids / assistant_names onto category rows. */
export async function attachAssistantsToCategories(categories) {
    const list = Array.from(categories || []);
    if (!list.length) {
        return [];
    }
    const links = await getGemAssistantCategoryLinksByCategoryIds({
        category_ids: list.map((row) => Number(row.id)).filter((id) => id >= 1),
    });
    const byCategory = new Map();
    for (const link of links) {
        const id = Number(link.tender_category_id);
        if (!byCategory.has(id)) {
            byCategory.set(id, []);
        }
        byCategory.get(id).push(link);
    }
    return list.map((category) => {
        const mapped = byCategory.get(Number(category.id)) || [];
        return {
            ...category,
            assistant_ids: mapped.map((row) => Number(row.assistant_id)),
            assistant_names: mapped.map((row) => row.assistant_name),
        };
    });
}

/** Attach category_ids / category_names onto assistant rows. */
export async function attachCategoriesToAssistants(assistants) {
    const list = Array.from(assistants || []);
    if (!list.length) {
        return [];
    }
    const links = await getGemAssistantCategoryLinksByAssistantIds({
        assistant_ids: list.map((row) => Number(row.id)).filter((id) => id >= 1),
    });
    const byAssistant = new Map();
    for (const link of links) {
        const id = Number(link.assistant_id);
        if (!byAssistant.has(id)) {
            byAssistant.set(id, []);
        }
        byAssistant.get(id).push(link);
    }
    return list.map((assistant) => {
        const mapped = byAssistant.get(Number(assistant.id)) || [];
        return {
            ...assistant,
            category_ids: mapped.map((row) => Number(row.tender_category_id)),
            category_names: mapped.map((row) => row.tender_category_name),
        };
    });
}
