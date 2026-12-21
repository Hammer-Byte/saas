/**
 * Reduces an Indian phone value to its 10 national digits (drops +91 / 91 / leading 0 and layout punctuation).
 * Returns null when fewer than 10 digits remain.
 */
export function normalizeIndianPhone(value) {
    const digits = String(value ?? "").replace(/[^\d]/g, "");
    if (digits.length < 10) return null;
    if (digits.length === 10) return digits;
    if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
    if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
    if (digits.length > 12) return digits.slice(-10);
    return digits;
}

/**
 * Display, dial and WhatsApp links for a stored phone value, or null when nothing sensible can be shown.
 * Indian numbers show their 10 digits and dial as +91; only mobiles (start 6-9) get a WhatsApp link
 * (landlines have none). "+<non-91>" numbers are treated as international and shown as typed.
 */
export function describePhone(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return null;
    const rawDigits = raw.replace(/[^\d]/g, "");
    if (raw.startsWith("+") && !rawDigits.startsWith("91")) {
        return rawDigits.length >= 8
            ? {
                  display: raw,
                  tel_url: `tel:+${rawDigits}`,
                  whatsapp_url: `https://wa.me/${rawDigits}`,
              }
            : null;
    }
    const national = normalizeIndianPhone(raw);
    if (!national) return null;
    return {
        display: national,
        tel_url: `tel:+91${national}`,
        whatsapp_url: /^[6-9]/.test(national) ? `https://wa.me/91${national}` : null,
    };
}
