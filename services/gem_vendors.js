import {
    attachVendorsToCategories,
    attachCategoriesToVendors,
    createGemVendor,
    deleteGemVendorById,
    getAllGemVendors,
    getGemVendorById,
    getGemVendorsByTenderCategoryId,
    replaceGemVendorCategories,
    replaceGemCategoryVendors,
    updateGemVendorById,
} from "../db/gem_vendors.js";
import {
    createVendorProductPhrase,
    deleteVendorProductPhrase,
    getProductPhrasesForVendor,
} from "../db/gem_vendor_product_phrases.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import { DUPLICATE_PHRASE_ERROR, phraseWordKey } from "../libs/phrase.js";
import { AUTHORITIES } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import { getCurrentUser } from "./authentication.js";
import {
    GEM_SCANNER_FEATURES,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

export function canManageGemVendors(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.MANAGE_GEM_VENDORS);
}

/** Assign vendors on an eligible tender detail (separate from catalog management). */
export function canAssignGemTenderVendors(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.ASSIGN_GEM_TENDER_VENDOR);
}

async function requireVendorCatalog({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.VENDORS],
    });
}

async function requireVendorList({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        any: [GEM_SCANNER_FEATURES.VENDORS, GEM_SCANNER_FEATURES.CATEGORIES],
    });
}

async function requireCategoryAssign({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.CATEGORIES],
    });
}

function asName(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 255);
}

function asWebsite(value) {
    const website = String(value || "")
        .trim()
        .slice(0, 512);
    return website || null;
}

function asDescription(value) {
    const description = String(value || "").trim();
    return description ? description.slice(0, 5000) : null;
}

function asPendingAction(value) {
    const pending = String(value || "").trim();
    return pending ? pending.slice(0, 5000) : null;
}

function asActive(value) {
    if (value === undefined || value === null || value === "") return true;
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    const text = String(value).trim().toLowerCase();
    if (["0", "false", "no", "off"].includes(text)) return false;
    return true;
}

function asEmails(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    const seen = new Set();
    const emails = [];
    for (const item of value) {
        const email = String(item || "")
            .trim()
            .slice(0, 255);
        if (!email) continue;
        const key = email.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        emails.push(email);
    }
    return emails;
}

function asPhones(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    const phones = [];
    const seen = new Set();
    for (const item of value) {
        const number = String(
            item && typeof item === "object" ? item.number : item || "",
        )
            .trim()
            .slice(0, 64);
        if (!number) continue;
        const key = number.replace(/\s+/g, "");
        if (seen.has(key)) continue;
        seen.add(key);
        phones.push({
            number,
            whatsapp: !!(item && typeof item === "object" && item.whatsapp),
        });
    }
    return phones;
}

function asCategoryIds(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return [...new Set(value.map(Number).filter((id) => id >= 1))];
}

async function validateCategoryIds(categoryIds) {
    for (const id of categoryIds) {
        const category = await getGemTenderCategoryById({ id });
        if (!category) {
            return { error: `Category not found: ${id}` };
        }
    }
    return { ok: true };
}

function contactsFromBody(body) {
    const emails = asEmails(body?.emails);
    const phones = asPhones(body?.phones);
    if (!emails.length) {
        return { error: "At least one email is required" };
    }
    if (!phones.length) {
        return { error: "At least one phone number is required" };
    }
    return {
        website: asWebsite(body?.website),
        emails_json: JSON.stringify(emails),
        phones_json: JSON.stringify(phones),
    };
}

export async function getGemVendors({ cookie, set, query }) {
    if (!(await requireVendorList({ cookie, set }))) {
        return scannerAuthError(set);
    }

    const tenderCategoryId = Number(query?.tender_category_id || 0);
    const base =
        tenderCategoryId >= 1
            ? await getGemVendorsByTenderCategoryId({
                  tender_category_id: tenderCategoryId,
              })
            : await getAllGemVendors();
    const vendors = await attachCategoriesToVendors(base);
    set.status = 200;
    return { vendors };
}

export async function getGemVendor({ params, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) {
        return scannerAuthError(set);
    }

    const vendor = await getGemVendorById({ id: params.id });
    if (!vendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    const [enriched] = await attachCategoriesToVendors([vendor]);
    set.status = 200;
    return { vendor: enriched };
}

export async function addGemVendor({ body, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) {
        return scannerAuthError(set);
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Vendor name is required" };
    }

    const contacts = contactsFromBody(body);
    if (contacts.error) {
        set.status = 400;
        return { error: contacts.error };
    }

    const categoryIds = asCategoryIds(body?.tender_category_ids ?? body?.category_ids);
    if (categoryIds.length) {
        const categoryCheck = await validateCategoryIds(categoryIds);
        if (categoryCheck.error) {
            set.status = 400;
            return { error: categoryCheck.error };
        }
    }

    const id = await createGemVendor({
        name,
        website: contacts.website,
        description: asDescription(body?.description),
        active: asActive(body?.active),
        pending_action: asPendingAction(body?.pending_action),
        emails_json: contacts.emails_json,
        phones_json: contacts.phones_json,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create vendor" };
    }

    if (categoryIds.length) {
        await replaceGemVendorCategories({
            vendor_id: id,
            tender_category_ids: categoryIds,
        });
    }

    const [vendor] = await attachCategoriesToVendors([
        await getGemVendorById({ id }),
    ]);
    set.status = 201;
    return { message: "Vendor created", vendor };
}

export async function updateGemVendor({ params, body, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) {
        return scannerAuthError(set);
    }

    const existingVendor = await getGemVendorById({ id: params.id });
    if (!existingVendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    const name = asName(body?.name);
    if (!name) {
        set.status = 400;
        return { error: "Vendor name is required" };
    }

    const contacts = contactsFromBody(body);
    if (contacts.error) {
        set.status = 400;
        return { error: contacts.error };
    }

    const hasCategoryField =
        body?.tender_category_ids !== undefined || body?.category_ids !== undefined;
    const categoryIds = asCategoryIds(body?.tender_category_ids ?? body?.category_ids);
    if (hasCategoryField && categoryIds.length) {
        const categoryCheck = await validateCategoryIds(categoryIds);
        if (categoryCheck.error) {
            set.status = 400;
            return { error: categoryCheck.error };
        }
    }

    await updateGemVendorById({
        id: existingVendor.id,
        name,
        website: contacts.website,
        description: asDescription(body?.description),
        active: asActive(body?.active),
        pending_action: asPendingAction(body?.pending_action),
        emails_json: contacts.emails_json,
        phones_json: contacts.phones_json,
    });
    if (hasCategoryField) {
        await replaceGemVendorCategories({
            vendor_id: existingVendor.id,
            tender_category_ids: categoryIds,
        });
    }

    const [vendor] = await attachCategoriesToVendors([
        await getGemVendorById({ id: existingVendor.id }),
    ]);
    set.status = 200;
    return { message: "Vendor updated", vendor };
}

export async function deleteGemVendor({ params, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) {
        return scannerAuthError(set);
    }

    const existingVendor = await getGemVendorById({ id: params.id });
    if (!existingVendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    await deleteGemVendorById({ id: existingVendor.id });
    set.status = 200;
    return { message: "Vendor deleted" };
}

export async function setCategoryVendors({ params, body, cookie, set }) {
    if (!(await requireCategoryAssign({ cookie, set }))) {
        return scannerAuthError(set);
    }

    const tenderCategoryId = Number(params.tenderCategoryId || params.id || 0);
    if (!(tenderCategoryId >= 1)) {
        set.status = 400;
        return { error: "Invalid category" };
    }

    const category = await getGemTenderCategoryById({ id: tenderCategoryId });
    if (!category) {
        set.status = 404;
        return { error: "Category not found" };
    }

    const vendorIds = Array.isArray(body?.vendor_ids)
        ? [...new Set(body.vendor_ids.map(Number).filter((id) => id >= 1))]
        : [];

    for (const vendorId of vendorIds) {
        const vendor = await getGemVendorById({ id: vendorId });
        if (!vendor) {
            set.status = 400;
            return { error: `Vendor not found: ${vendorId}` };
        }
    }

    await replaceGemCategoryVendors({
        tender_category_id: tenderCategoryId,
        vendor_ids: vendorIds,
    });

    const [enriched] = await attachVendorsToCategories([category]);
    set.status = 200;
    return { message: "Category vendors updated", category: enriched };
}

export async function setVendorCategories({ params, body, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) {
        return scannerAuthError(set);
    }

    const vendorId = Number(params.id || 0);
    if (!(vendorId >= 1)) {
        set.status = 400;
        return { error: "Invalid vendor" };
    }

    const existingVendor = await getGemVendorById({ id: vendorId });
    if (!existingVendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    const categoryIds = asCategoryIds(body?.tender_category_ids ?? body?.category_ids);
    const categoryCheck = await validateCategoryIds(categoryIds);
    if (categoryCheck.error) {
        set.status = 400;
        return { error: categoryCheck.error };
    }

    await replaceGemVendorCategories({
        vendor_id: vendorId,
        tender_category_ids: categoryIds,
    });

    const [vendor] = await attachCategoriesToVendors([
        await getGemVendorById({ id: vendorId }),
    ]);
    set.status = 200;
    return { message: "Vendor categories updated", vendor };
}

export async function getGemVendorProductPhrases({ params, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) return scannerAuthError(set);

    const vendorId = Number(params.id || 0);
    if (!(vendorId >= 1)) {
        set.status = 400;
        return { error: "Invalid vendor" };
    }
    const vendor = await getGemVendorById({ id: vendorId });
    if (!vendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    set.status = 200;
    return {
        phrases: await getProductPhrasesForVendor({ vendor_id: vendorId }),
    };
}

export async function addGemVendorProductPhrase({ params, body, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) return scannerAuthError(set);

    const vendorId = Number(params.id || 0);
    const phrase = asName(body?.phrase);
    if (!(vendorId >= 1)) {
        set.status = 400;
        return { error: "Invalid vendor" };
    }
    if (!phrase) {
        set.status = 400;
        return { error: "Phrase is required" };
    }

    const vendor = await getGemVendorById({ id: vendorId });
    if (!vendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    const wantedKey = phraseWordKey(phrase);
    const sameWords = ((await getProductPhrasesForVendor({ vendor_id: vendorId })) ?? []).find(
        (row) => phraseWordKey(row.phrase) === wantedKey,
    );
    if (sameWords) {
        set.status = 409;
        return { error: `${DUPLICATE_PHRASE_ERROR}: "${sameWords.phrase}"` };
    }

    const phraseId = await createVendorProductPhrase({
        vendor_id: vendorId,
        phrase,
    });
    if (!phraseId) {
        set.status = 409;
        return { error: "Could not add phrase (duplicate or invalid)" };
    }

    set.status = 201;
    return {
        message: "Product phrase added",
        phrase: { id: phraseId, vendor_id: vendorId, phrase },
        phrases: await getProductPhrasesForVendor({ vendor_id: vendorId }),
    };
}

export async function removeGemVendorProductPhrase({ params, cookie, set }) {
    if (!(await requireVendorCatalog({ cookie, set }))) return scannerAuthError(set);

    const vendorId = Number(params.id || 0);
    const phraseId = Number(params.phraseId || 0);
    if (!(vendorId >= 1) || !(phraseId >= 1)) {
        set.status = 400;
        return { error: "Invalid vendor or phrase" };
    }

    const vendor = await getGemVendorById({ id: vendorId });
    if (!vendor) {
        set.status = 404;
        return { error: "Vendor not found" };
    }

    const removed = await deleteVendorProductPhrase({
        id: phraseId,
        vendor_id: vendorId,
    });
    if (!removed) {
        set.status = 404;
        return { error: "Phrase not found" };
    }

    set.status = 200;
    return {
        message: "Product phrase removed",
        phrases: await getProductPhrasesForVendor({ vendor_id: vendorId }),
    };
}
