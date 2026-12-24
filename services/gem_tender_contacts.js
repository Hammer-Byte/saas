import {
    createGemTenderContact,
    deleteGemTenderContactById,
    getAllGemTenderContactsByTenderId,
    getGemTenderContactById,
} from "../db/gem_tender_contacts.js";
import { getGemTenderById } from "../db/gem_tenders.js";
import { describePhone, normalizeIndianPhone } from "../libs/phone.js";
import { getCurrentUser } from "./authentication.js";
import { canOperateAssignedTender, canUseGemTenders, logGemTenderActivity } from "./gem_tenders.js";

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const emailKey = (value) => String(value || "").trim().toLowerCase();
const phoneKey = (value) => normalizeIndianPhone(value) || String(value || "").replace(/[^\d]/g, "");

/** Emails and phones already on the tender: the scanned buyer / HOD ones and every saved contact. */
async function knownContactKeys(tender) {
    const emails = new Set([emailKey(tender.buyer_email), emailKey(tender.hod_email)].filter(Boolean));
    const phones = new Set([phoneKey(tender.buyer_phone)].filter(Boolean));
    for (const contact of await getAllGemTenderContactsByTenderId({ gem_tender_id: tender.id })) {
        if (contact.email) emails.add(emailKey(contact.email));
        if (contact.phone) phones.add(phoneKey(contact.phone));
    }
    return { emails, phones };
}

/**
 * Saves the contacts an AI reply returned. An email or phone the tender already has is dropped (a contact
 * left with neither is skipped), so re-running the analysis does not duplicate anything. Returns how many were saved.
 */
export async function saveAiContactsForGemTender({ tender, contacts, userId }) {
    if (!Array.isArray(contacts) || !contacts.length) return 0;
    const known = await knownContactKeys(tender);
    let saved = 0;
    for (const contact of contacts) {
        const email = contact.email && !known.emails.has(emailKey(contact.email)) ? contact.email : null;
        const phone = contact.phone && !known.phones.has(phoneKey(contact.phone)) ? contact.phone : null;
        if (!email && !phone) continue;
        const id = await createGemTenderContact({
            gem_tender_id: tender.id,
            name: contact.name,
            designation: contact.designation,
            email,
            phone,
            source: "ai",
            created_by: userId ?? null,
        });
        if (!id) continue;
        if (email) known.emails.add(emailKey(email));
        if (phone) known.phones.add(phoneKey(phone));
        saved += 1;
    }
    if (saved && userId) {
        await logGemTenderActivity({
            gem_tender_id: tender.id,
            user_id: userId,
            activity: `AI added ${saved} contact(s)`,
        });
    }
    return saved;
}

/** A tender's saved contacts with the display / call / WhatsApp details of each phone. */
export async function loadGemTenderContacts({ gem_tender_id }) {
    return (await getAllGemTenderContactsByTenderId({ gem_tender_id })).map((contact) => ({
        ...contact,
        phone_info: describePhone(contact.phone),
    }));
}

async function requireContactUser({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return null;
    }
    if (!canUseGemTenders(currentUser)) {
        set.status = 403;
        return null;
    }
    return currentUser;
}

const contactLabel = (contact) =>
    [contact.name, contact.email, contact.phone].filter(Boolean).join(" · ") || "contact";

export async function getGemTenderContacts({ query, cookie, set }) {
    const currentUser = await requireContactUser({ cookie, set });
    if (!currentUser) return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    set.status = 200;
    return { contacts: await loadGemTenderContacts({ gem_tender_id: query.gem_tender_id }) };
}

export async function addGemTenderContact({ body, cookie, set }) {
    const currentUser = await requireContactUser({ cookie, set });
    if (!currentUser) return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };

    const tender = await getGemTenderById({ id: body.gem_tender_id });
    if (!tender) {
        set.status = 404;
        return { error: "Tender not found" };
    }
    if (
        !canOperateAssignedTender({
            currentUser,
            assigneeUserId: tender.assignee_user_id,
            locked: !!Number(tender.locked),
        })
    ) {
        set.status = 403;
        return { error: "Only the assignee or a super admin can add contacts to an unlocked tender" };
    }

    const name = body.name.trim();
    const designation = body.designation.trim();
    const email = body.email.trim();
    const phone = body.phone.trim();
    if (!email && !phone) {
        set.status = 400;
        return { error: "Enter an email or a phone number" };
    }
    if (email && !EMAIL_PATTERN.test(email)) {
        set.status = 400;
        return { error: "Enter a valid email address" };
    }
    if (phone && phone.replace(/[^\d]/g, "").length < 8) {
        set.status = 400;
        return { error: "Enter a valid phone number" };
    }
    const known = await knownContactKeys(tender);
    if ((email && known.emails.has(emailKey(email))) || (phone && known.phones.has(phoneKey(phone)))) {
        set.status = 409;
        return { error: "This email or phone is already on the tender" };
    }

    const id = await createGemTenderContact({
        gem_tender_id: tender.id,
        name: name || null,
        designation: designation || null,
        email: email || null,
        phone: phone || null,
        source: "manual",
        created_by: currentUser.id,
    });
    if (!id) {
        set.status = 500;
        return { error: "Failed to add the contact" };
    }
    await logGemTenderActivity({
        gem_tender_id: tender.id,
        user_id: currentUser.id,
        activity: `Added contact: ${contactLabel({ name, email, phone })}`,
    });
    set.status = 201;
    return { message: "Contact added", contact: await getGemTenderContactById({ id }) };
}

export async function deleteGemTenderContact({ params, cookie, set }) {
    const currentUser = await requireContactUser({ cookie, set });
    if (!currentUser) return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };

    const existingContact = await getGemTenderContactById({ id: params.id });
    if (!existingContact) {
        set.status = 404;
        return { error: "Contact not found" };
    }
    const tender = await getGemTenderById({ id: existingContact.gem_tender_id });
    if (
        !tender ||
        !canOperateAssignedTender({
            currentUser,
            assigneeUserId: tender.assignee_user_id,
            locked: !!Number(tender.locked),
        })
    ) {
        set.status = 403;
        return { error: "Only the assignee or a super admin can delete contacts on an unlocked tender" };
    }
    await deleteGemTenderContactById({ id: existingContact.id });
    await logGemTenderActivity({
        gem_tender_id: tender.id,
        user_id: currentUser.id,
        activity: `Deleted contact: ${contactLabel(existingContact)}`,
    });
    set.status = 200;
    return { message: "Contact deleted" };
}
