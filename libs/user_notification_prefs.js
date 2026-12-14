import {
    NOTIFICATION_EVENT_BY_KEY,
    NOTIFICATION_EVENT_KEYS,
    NOTIFICATION_EVENTS,
} from "../constants.js";
import { getUserNotificationPreferencesByUserId } from "../db/user_notification_preferences.js";

export { NOTIFICATION_EVENT_KEYS };

function asBool(value, fallback = false) {
    if (value === undefined || value === null) return fallback;
    return value === true || value === 1 || value === "1";
}

export function getCatalogDefault(eventKey) {
    const event = NOTIFICATION_EVENT_BY_KEY[eventKey];
    const channels = event?.defaultChannels || ["professional"];
    return {
        enabled: true,
        use_professional: channels.includes("professional"),
        use_personal: channels.includes("personal"),
    };
}

function normalizePref(pref, eventKey) {
    if (!pref) {
        return getCatalogDefault(eventKey);
    }
    return {
        enabled: asBool(pref.enabled, true),
        use_professional: asBool(pref.use_professional, false),
        use_personal: asBool(pref.use_personal, false),
    };
}

/**
 * Resolve destination addresses for a staff user + event.
 * @param {object} user - must include email / personal_email
 * @param {string} eventKey
 * @param {object|null} pref - DB row or null for catalog defaults
 * @returns {string[]}
 */
export function resolveNotificationEmails(user, eventKey, pref = null) {
    const effective = normalizePref(pref, eventKey);
    if (!effective.enabled) {
        return [];
    }

    const emails = [];
    const seen = new Set();
    const push = (address) => {
        const email = String(address || "").trim();
        if (!email) return;
        const key = email.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        emails.push(email);
    };

    if (effective.use_professional) {
        push(user?.email);
    }
    if (effective.use_personal) {
        push(user?.personal_email);
    }
    return emails;
}

export async function loadNotificationPrefsMap(userId) {
    const id = Number(userId);
    if (!(id >= 1)) {
        return new Map();
    }
    const rows = await getUserNotificationPreferencesByUserId({ user_id: id });
    const map = new Map();
    for (const row of rows || []) {
        map.set(row.event_key, row);
    }
    return map;
}

export function resolveNotificationEmailsFromMap(user, eventKey, prefsMap) {
    const pref = prefsMap?.get?.(eventKey) ?? null;
    return resolveNotificationEmails(user, eventKey, pref);
}

export async function resolveNotificationEmailsForUser(user, eventKey) {
    if (!user?.id) {
        return resolveNotificationEmails(user, eventKey, null);
    }
    const prefsMap = await loadNotificationPrefsMap(user.id);
    return resolveNotificationEmailsFromMap(user, eventKey, prefsMap);
}

/**
 * Build merged preference state for UI: catalog events + saved rows.
 */
export function mergePreferencesForUser(savedRows) {
    const byKey = new Map((savedRows || []).map((row) => [row.event_key, row]));
    return NOTIFICATION_EVENTS.map((event) => {
        const saved = byKey.get(event.key);
        const effective = normalizePref(saved || null, event.key);
        return {
            event_key: event.key,
            category: event.category,
            label: event.label,
            enabled: effective.enabled,
            use_professional: effective.use_professional,
            use_personal: effective.use_personal,
            saved: Boolean(saved),
        };
    });
}
