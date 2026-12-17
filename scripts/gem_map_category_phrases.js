/**
 * Ops helper: rename/create categories and map unique phrases after you supply a JSON file.
 *
 * Usage:
 *   bun scripts/gem_map_category_phrases.js path/to/mapping.json [--dry-run]
 *
 * mapping.json shape:
 * {
 *   "categories": [
 *     {
 *       "name": "Hospital Furniture",
 *       "rename_from": "Old Name",          // optional: rename existing row first
 *       "kind": "product",                  // product | service
 *       "active": true,
 *       "quantity_applicable": false,
 *       "quantity_min": null,
 *       "quantity_max": null,
 *       "phrases": ["Operating Table", "Patient Bed"]
 *     }
 *   ]
 * }
 *
 * Phrases are upserted into GEM_IN_SCOPE_PHRASES (unique by exact phrase text after trim)
 * and linked via GEM_TENDER_CATEGORY_PHRASES. Existing unmapped phrases are left alone.
 */

import { readFile } from "fs/promises";
import { generateDBTables } from "../libs/db.js";
import {
    createGemTenderCategory,
    getGemTenderCategoryByName,
    updateGemTenderCategoryById,
} from "../db/gem_tender_categories.js";
import {
    createGemInScopePhrase,
    getAllGemInScopePhrases,
} from "../db/gem_in_scope_phrases.js";
import { linkPhraseToTenderCategory } from "../db/gem_tender_category_phrases.js";

function asName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

async function main() {
    const args = process.argv.slice(2).filter((arg) => arg !== "--dry-run");
    const dryRun = process.argv.includes("--dry-run");
    const filePath = args[0];
    if (!filePath) {
        console.error("Usage: bun scripts/gem_map_category_phrases.js mapping.json [--dry-run]");
        process.exit(1);
    }

    await generateDBTables();
    const payload = JSON.parse(await readFile(filePath, "utf8"));
    const categories = Array.isArray(payload?.categories) ? payload.categories : [];
    if (!categories.length) {
        console.error("No categories in mapping file.");
        process.exit(1);
    }

    const allPhrases = (await getAllGemInScopePhrases()) ?? [];
    const phraseByLower = new Map(
        allPhrases.map((row) => [String(row.phrase).toLowerCase(), row]),
    );

    let createdCategories = 0;
    let renamedCategories = 0;
    let createdPhrases = 0;
    let linkedPhrases = 0;

    for (const entry of categories) {
        const name = asName(entry.name);
        if (!name) continue;

        const renameFrom = asName(entry.rename_from);
        let category = renameFrom ? await getGemTenderCategoryByName({ name: renameFrom }) : null;
        if (category && renameFrom !== name) {
            if (!dryRun) {
                await updateGemTenderCategoryById({
                    id: category.id,
                    name,
                    kind: entry.kind,
                    active: entry.active !== false,
                    quantity_applicable: !!entry.quantity_applicable,
                    quantity_min: entry.quantity_min ?? null,
                    quantity_max: entry.quantity_max ?? null,
                });
            }
            renamedCategories += 1;
            category = { ...category, name };
            console.log(`Renamed category "${renameFrom}" → "${name}"`);
        }

        if (!category) {
            category = await getGemTenderCategoryByName({ name });
        }

        if (!category) {
            if (!dryRun) {
                const id = await createGemTenderCategory({
                    name,
                    kind: entry.kind,
                    active: entry.active !== false,
                    quantity_applicable: !!entry.quantity_applicable,
                    quantity_min: entry.quantity_min ?? null,
                    quantity_max: entry.quantity_max ?? null,
                });
                category = { id, name };
            } else {
                category = { id: -1, name };
            }
            createdCategories += 1;
            console.log(`Created category "${name}"`);
        } else if (!renameFrom || renameFrom === name) {
            if (!dryRun) {
                await updateGemTenderCategoryById({
                    id: category.id,
                    name,
                    kind: entry.kind ?? category.kind,
                    active: entry.active === undefined ? !!Number(category.active) : !!entry.active,
                    quantity_applicable:
                        entry.quantity_applicable === undefined
                            ? !!Number(category.quantity_applicable)
                            : !!entry.quantity_applicable,
                    quantity_min:
                        entry.quantity_min === undefined ? category.quantity_min : entry.quantity_min,
                    quantity_max:
                        entry.quantity_max === undefined ? category.quantity_max : entry.quantity_max,
                });
            }
            console.log(`Updated category "${name}"`);
        }

        for (const rawPhrase of entry.phrases || []) {
            const phrase = asName(rawPhrase);
            if (!phrase) continue;
            let phraseRow = phraseByLower.get(phrase.toLowerCase());
            if (!phraseRow) {
                if (!dryRun) {
                    const id = await createGemInScopePhrase({ phrase, created_by: null });
                    phraseRow = { id, phrase };
                } else {
                    phraseRow = { id: -1, phrase };
                }
                phraseByLower.set(phrase.toLowerCase(), phraseRow);
                createdPhrases += 1;
                console.log(`  + phrase "${phrase}"`);
            }
            if (!dryRun && Number(category.id) >= 1 && Number(phraseRow.id) >= 1) {
                await linkPhraseToTenderCategory({
                    tender_category_id: category.id,
                    phrase_id: phraseRow.id,
                });
            }
            linkedPhrases += 1;
        }
    }

    console.log(
        `\nDone${dryRun ? " (dry-run)" : ""}. categories created=${createdCategories} renamed=${renamedCategories}; phrases created=${createdPhrases} linked=${linkedPhrases}`,
    );
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
