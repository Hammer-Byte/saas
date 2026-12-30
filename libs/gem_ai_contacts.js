const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const MAX_CONTACTS = 20;
const PHONE_IN_TEXT = /\+?\d[\d\s()-]{6,}\d/g;

function text(value, max) {
    return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function toList(value) {
    if (Array.isArray(value)) return value.flatMap(toList);
    if (value == null) return [];
    return String(value).split(/[,;\n]+/).map((item) => item.trim()).filter(Boolean);
}

function emailsOf(value) {
    return toList(value).flatMap((item) => item.match(EMAIL_PATTERN) || []);
}

const digitCount = (value) => value.replace(/[^\d]/g, "").length;

/** "98765 43210 / 98250 11111" is two numbers; "011-2345678/79" (a short tail) stays one. */
function splitPhoneList(item) {
    const parts = item.split("/").map((part) => part.trim()).filter(Boolean);
    return parts.length > 1 && parts.every((part) => digitCount(part) >= 8) ? parts : [item];
}

function phonesOf(value) {
    return toList(value)
        .flatMap(splitPhoneList)
        .filter((item) => digitCount(item) >= 8)
        .map((item) => text(item, 64));
}

/**
 * Reads the optional `contacts` key of the AI reply: an array of `{ name, designation, email, phone }`
 * (also tolerates `emails` / `phones` lists and plain strings). Returns rows with at most one email and one
 * phone each; a contact with several emails or phones becomes several rows with the same name.
 */
export function parseAiContacts(raw) {
    if (!Array.isArray(raw)) return [];
    const rows = [];
    for (const entry of raw) {
        const loose = typeof entry === "string" ? entry : "";
        const source = entry && typeof entry === "object" ? entry : { email: loose, phone: loose.match(PHONE_IN_TEXT) || [] };
        const name = text(source.name ?? source.contact_name, 160);
        const designation = text(source.designation ?? source.role ?? source.title, 160);
        const emails = emailsOf(source.emails ?? source.email ?? source.email_id);
        const phones = phonesOf(source.phones ?? source.phone ?? source.mobile ?? source.contact_number);
        const count = Math.max(emails.length, phones.length);
        if (!count) continue;
        for (let index = 0; index < count; index++) {
            rows.push({
                name: name || null,
                designation: designation || null,
                email: emails[index] || null,
                phone: phones[index] || null,
            });
        }
    }
    return rows.slice(0, MAX_CONTACTS);
}
