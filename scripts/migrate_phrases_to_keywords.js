// One-off, idempotent: turns every phrase linked to a category into single-word category keywords.
// Run after the server has started once (it creates GEM_TENDER_CATEGORY_KEYWORDS):
//   bun scripts/migrate_phrases_to_keywords.js
import {
    createGemTenderCategoryKeywords,
    getAllGemCategoryPhraseLinksForMigration,
} from "../db/gem_tender_category_keywords.js";

const STOP_WORDS = new Set(
    "of and the for with in to a an or on at by as is are be from this that".split(" "),
);

function keywordsOfPhrase(phrase) {
    return String(phrase || "")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word && !STOP_WORDS.has(word) && (word.length >= 3 || /^\d+$/.test(word)));
}

const links = await getAllGemCategoryPhraseLinksForMigration();
const byCategory = new Map();
for (const link of links) {
    const id = Number(link.tender_category_id);
    if (!byCategory.has(id)) byCategory.set(id, new Set());
    for (const word of keywordsOfPhrase(link.phrase)) byCategory.get(id).add(word.slice(0, 64));
}
for (const [categoryId, words] of byCategory) {
    const ok = await createGemTenderCategoryKeywords({
        tender_category_id: categoryId,
        keywords: [...words],
    });
    console.log(`category ${categoryId}: ${words.size} keyword(s) ${ok ? "saved" : "FAILED"}`);
}
console.log(`Done: ${byCategory.size} categor${byCategory.size === 1 ? "y" : "ies"} migrated.`);
process.exit(0);
