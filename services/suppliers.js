import { AUTHORITIES } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import transporter from "../libs/transporter.js";
import {
    createSupplier,
    deleteSupplierById,
    getAllSuppliers,
    getSupplierById,
    getSuppliersByIds,
    updateSupplierById,
} from "../db/suppliers.js";
import {
    createSupplierPhone,
    deleteSupplierPhonesBySupplierId,
    getSupplierPhonesBySupplierId,
    getSupplierPhonesBySupplierIds,
} from "../db/supplier_phones.js";
import {
    createSupplierEmail,
    deleteSupplierEmailsBySupplierId,
    getSupplierEmailsBySupplierId,
    getSupplierEmailsBySupplierIds,
} from "../db/supplier_emails.js";
import {
    createSupplierCategoryLink,
    deleteSupplierCategoryLinksBySupplierId,
    getSupplierCategoryLinksBySupplierId,
    getSupplierCategoryLinksBySupplierIds,
} from "../db/supplier_category_links.js";
import {
    createSupplierSubcategoryLink,
    deleteSupplierSubcategoryLinksBySupplierId,
    getSupplierSubcategoryLinksBySupplierId,
    getSupplierSubcategoryLinksBySupplierIds,
} from "../db/supplier_subcategory_links.js";
import { getSupplierCategoryById } from "../db/supplier_categories.js";
import { getSupplierSubcategoriesByIds } from "../db/supplier_subcategories.js";
import { getCurrentUser } from "./authentication.js";

export function canUseSuppliers(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    if (currentUser.super_admin) {
        return true;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.USE_PAGE_SUPPLIERS);
}

export async function requireSuppliersUser({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!canUseSuppliers(currentUser)) {
        set.status = 403;
        return { error: "You do not have access to Suppliers", currentUser };
    }
    return { currentUser };
}

function normalizeOptionalText(value) {
    const text = String(value ?? "").trim();
    return text || null;
}

function parseIdList(values) {
    if (values == null) {
        return { ids: [] };
    }
    if (!Array.isArray(values)) {
        return { error: "Expected a list of ids" };
    }
    const ids = [];
    const seen = new Set();
    for (const value of values) {
        const id = Number(value);
        if (!Number.isInteger(id) || id < 1) {
            return { error: "Invalid id in list" };
        }
        if (seen.has(id)) {
            continue;
        }
        seen.add(id);
        ids.push(id);
    }
    return { ids };
}

function parsePhones(phones) {
    if (phones == null) {
        return { phones: [] };
    }
    if (!Array.isArray(phones)) {
        return { error: "Phones must be a list" };
    }

    const normalizedPhones = [];
    const seen = new Set();
    for (const row of phones) {
        const phone = String(row?.phone || "").trim();
        if (!phone) {
            continue;
        }
        if (phone.length > 32) {
            return { error: "Phone number is too long" };
        }
        const key = phone.toLowerCase();
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        normalizedPhones.push({
            phone,
            is_whatsapp: !!row?.is_whatsapp,
        });
    }

    return { phones: normalizedPhones };
}

function parseEmails(emails) {
    if (emails == null) {
        return { emails: [] };
    }
    if (!Array.isArray(emails)) {
        return { error: "Emails must be a list" };
    }

    const normalizedEmails = [];
    const seen = new Set();
    for (const row of emails) {
        const email = String(row?.email || row || "")
            .trim()
            .toLowerCase();
        if (!email) {
            continue;
        }
        if (email.length > 255 || !email.includes("@")) {
            return { error: "Enter a valid email address" };
        }
        if (seen.has(email)) {
            continue;
        }
        seen.add(email);
        normalizedEmails.push({ email });
    }

    return { emails: normalizedEmails };
}

function parseQueryIdList(value) {
    if (value == null || value === "") {
        return [];
    }
    const raw = Array.isArray(value) ? value : String(value).split(",");
    const ids = [];
    const seen = new Set();
    for (const piece of raw) {
        const id = Number(String(piece).trim());
        if (!Number.isInteger(id) || id < 1 || seen.has(id)) {
            continue;
        }
        seen.add(id);
        ids.push(id);
    }
    return ids;
}

async function parseSupplierPayload(body) {
    const phonesResult = parsePhones(body.phones);
    if (phonesResult.error) {
        return { error: phonesResult.error };
    }

    const emailsResult = parseEmails(body.emails);
    if (emailsResult.error) {
        return { error: emailsResult.error };
    }

    if (!phonesResult.phones.length && !emailsResult.emails.length) {
        return { error: "Add at least one phone number or email" };
    }

    const categoryResult = parseIdList(body.category_ids);
    if (categoryResult.error) {
        return { error: categoryResult.error };
    }
    if (!categoryResult.ids.length) {
        return { error: "Select at least one category" };
    }

    const subcategoryResult = parseIdList(body.subcategory_ids);
    if (subcategoryResult.error) {
        return { error: subcategoryResult.error };
    }
    if (!subcategoryResult.ids.length) {
        return { error: "Select at least one subcategory" };
    }

    for (const categoryId of categoryResult.ids) {
        const category = await getSupplierCategoryById({ id: categoryId });
        if (!category) {
            return { error: "One or more categories were not found" };
        }
    }

    const subcategories = await getSupplierSubcategoriesByIds({
        ids: subcategoryResult.ids,
    });
    if (subcategories.length !== subcategoryResult.ids.length) {
        return { error: "One or more subcategories were not found" };
    }

    const categoryIdSet = new Set(categoryResult.ids);
    for (const subcategory of subcategories) {
        if (!categoryIdSet.has(Number(subcategory.category_id))) {
            return {
                error: "Every subcategory must belong to one of the selected categories",
            };
        }
    }

    return {
        name: normalizeOptionalText(body.name),
        website: normalizeOptionalText(body.website),
        note: normalizeOptionalText(body.note),
        phones: phonesResult.phones,
        emails: emailsResult.emails,
        category_ids: categoryResult.ids,
        subcategory_ids: subcategoryResult.ids,
    };
}

async function replaceSupplierRelations({
    supplier_id,
    phones,
    emails,
    category_ids,
    subcategory_ids,
}) {
    await deleteSupplierPhonesBySupplierId({ supplier_id });
    await deleteSupplierEmailsBySupplierId({ supplier_id });
    await deleteSupplierCategoryLinksBySupplierId({ supplier_id });
    await deleteSupplierSubcategoryLinksBySupplierId({ supplier_id });

    for (const phoneRow of phones) {
        await createSupplierPhone({
            supplier_id,
            phone: phoneRow.phone,
            is_whatsapp: phoneRow.is_whatsapp,
        });
    }
    for (const emailRow of emails) {
        await createSupplierEmail({
            supplier_id,
            email: emailRow.email,
        });
    }
    for (const category_id of category_ids) {
        await createSupplierCategoryLink({ supplier_id, category_id });
    }
    for (const subcategory_id of subcategory_ids) {
        await createSupplierSubcategoryLink({ supplier_id, subcategory_id });
    }
}

function groupBySupplierId(rows, key = "supplier_id") {
    const map = new Map();
    for (const row of rows) {
        const supplierId = Number(row[key]);
        if (!map.has(supplierId)) {
            map.set(supplierId, []);
        }
        map.get(supplierId).push(row);
    }
    return map;
}

export async function enrichSuppliers(suppliers) {
    if (!suppliers?.length) {
        return [];
    }
    const supplierIds = suppliers.map((supplier) => Number(supplier.id));
    const [phones, emails, categoryLinks, subcategoryLinks] = await Promise.all([
        getSupplierPhonesBySupplierIds({ supplier_ids: supplierIds }),
        getSupplierEmailsBySupplierIds({ supplier_ids: supplierIds }),
        getSupplierCategoryLinksBySupplierIds({ supplier_ids: supplierIds }),
        getSupplierSubcategoryLinksBySupplierIds({ supplier_ids: supplierIds }),
    ]);

    const phonesBySupplier = groupBySupplierId(phones);
    const emailsBySupplier = groupBySupplierId(emails);
    const categoriesBySupplier = groupBySupplierId(categoryLinks);
    const subcategoriesBySupplier = groupBySupplierId(subcategoryLinks);

    return suppliers.map((supplier) => {
        const id = Number(supplier.id);
        return {
            ...supplier,
            phones: phonesBySupplier.get(id) || [],
            emails: emailsBySupplier.get(id) || [],
            categories: categoriesBySupplier.get(id) || [],
            subcategories: subcategoriesBySupplier.get(id) || [],
        };
    });
}

export async function getSupplierDetail({ supplier_id }) {
    const supplier = await getSupplierById({ id: supplier_id });
    if (!supplier) {
        return null;
    }
    const [enriched] = await enrichSuppliers([supplier]);
    return enriched;
}

function supplierMatchesFilters(supplier, { categoryIds, subcategoryIds }) {
    if (categoryIds.length) {
        const supplierCategoryIds = new Set(
            (supplier.categories || []).map((row) => Number(row.category_id)),
        );
        if (!categoryIds.some((id) => supplierCategoryIds.has(id))) {
            return false;
        }
    }
    if (subcategoryIds.length) {
        const supplierSubcategoryIds = new Set(
            (supplier.subcategories || []).map((row) => Number(row.subcategory_id)),
        );
        if (!subcategoryIds.some((id) => supplierSubcategoryIds.has(id))) {
            return false;
        }
    }
    return true;
}

export async function listSuppliersForPage({ categoryIds = [], subcategoryIds = [] } = {}) {
    const suppliers = await enrichSuppliers(await getAllSuppliers());
    if (!categoryIds.length && !subcategoryIds.length) {
        return suppliers;
    }
    return suppliers.filter((supplier) =>
        supplierMatchesFilters(supplier, { categoryIds, subcategoryIds }),
    );
}

export async function getSuppliers({ cookie, set, query }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const categoryIds = parseQueryIdList(query?.category_ids);
    const subcategoryIds = parseQueryIdList(query?.subcategory_ids);
    const suppliers = await listSuppliersForPage({ categoryIds, subcategoryIds });
    set.status = 200;
    return { suppliers };
}

export async function addSupplier({ body, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const payload = await parseSupplierPayload(body);
    if (payload.error) {
        set.status = 400;
        return { error: payload.error };
    }

    const id = await createSupplier({
        name: payload.name,
        website: payload.website,
        note: payload.note,
    });
    if (!id) {
        set.status = 400;
        return { error: "Failed to create supplier" };
    }

    await replaceSupplierRelations({
        supplier_id: id,
        phones: payload.phones,
        emails: payload.emails,
        category_ids: payload.category_ids,
        subcategory_ids: payload.subcategory_ids,
    });

    set.status = 201;
    return {
        message: "Supplier created",
        supplier: await getSupplierDetail({ supplier_id: id }),
    };
}

export async function updateSupplier({ body, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const existingSupplier = await getSupplierById({ id: body.id });
    if (!existingSupplier) {
        set.status = 404;
        return { error: "Supplier not found" };
    }

    const payload = await parseSupplierPayload(body);
    if (payload.error) {
        set.status = 400;
        return { error: payload.error };
    }

    await updateSupplierById({
        id: existingSupplier.id,
        name: payload.name,
        website: payload.website,
        note: payload.note,
    });

    await replaceSupplierRelations({
        supplier_id: existingSupplier.id,
        phones: payload.phones,
        emails: payload.emails,
        category_ids: payload.category_ids,
        subcategory_ids: payload.subcategory_ids,
    });

    set.status = 200;
    return {
        message: "Supplier updated",
        supplier: await getSupplierDetail({ supplier_id: existingSupplier.id }),
    };
}

export async function deleteSupplier({ params, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const existingSupplier = await getSupplierById({ id: params.id });
    if (!existingSupplier) {
        set.status = 404;
        return { error: "Supplier not found" };
    }

    await deleteSupplierById({ id: existingSupplier.id });
    set.status = 204;
}

export async function sendSupplierEmail({ body, cookie, set }) {
    const access = await requireSuppliersUser({ cookie, set });
    if (access.error) {
        return { error: access.error };
    }

    const to = String(body?.to || "")
        .trim()
        .toLowerCase();
    const subject = String(body?.subject || "").trim();
    const emailBody = String(body?.body || "").trim();

    if (!to || !to.includes("@")) {
        set.status = 400;
        return { error: "Enter a valid To email address" };
    }
    if (!subject) {
        set.status = 400;
        return { error: "Subject is required" };
    }
    if (!emailBody) {
        set.status = 400;
        return { error: "Body is required" };
    }

    let suppliers;
    if (body?.all) {
        suppliers = await getAllSuppliers();
    } else {
        const idsResult = parseIdList(body?.supplier_ids);
        if (idsResult.error) {
            set.status = 400;
            return { error: idsResult.error };
        }
        if (!idsResult.ids.length) {
            set.status = 400;
            return { error: "Select at least one supplier" };
        }
        suppliers = await getSuppliersByIds({ ids: idsResult.ids });
    }

    if (!suppliers.length) {
        set.status = 400;
        return { error: "No suppliers found for this email" };
    }

    const emails = await getSupplierEmailsBySupplierIds({
        supplier_ids: suppliers.map((supplier) => Number(supplier.id)),
    });

    const emailsBySupplier = groupBySupplierId(emails);
    const bccEmails = [];
    const seen = new Set();
    let skipped = 0;

    for (const supplier of suppliers) {
        const rows = emailsBySupplier.get(Number(supplier.id)) || [];
        if (!rows.length) {
            skipped += 1;
            continue;
        }
        for (const row of rows) {
            const email = String(row.email || "")
                .trim()
                .toLowerCase();
            if (!email || seen.has(email)) {
                continue;
            }
            seen.add(email);
            bccEmails.push(email);
        }
    }

    if (!bccEmails.length) {
        set.status = 400;
        return {
            error: "None of the selected suppliers have an email address",
            skipped,
        };
    }

    transporter.transport({
        recipient: to,
        subject,
        body: emailBody,
        bcc: bccEmails,
    });

    set.status = 200;
    return {
        message: "Email queued",
        bcc_count: bccEmails.length,
        skipped,
    };
}
