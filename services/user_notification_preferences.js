import {
    NOTIFICATION_CATEGORIES,
    NOTIFICATION_EVENTS,
    NOTIFICATION_EVENT_KEY_SET,
} from "../constants.js";
import { getUserById } from "../db/users.js";
import {
    getUserNotificationPreferencesByUserId,
    upsertUserNotificationPreferencesBatch,
} from "../db/user_notification_preferences.js";
import { mergePreferencesForUser } from "../libs/user_notification_prefs.js";

export async function getUserNotificationPreferences({ params, set }) {
    const userId = Number(params.id);
    const user = await getUserById({ id: userId });
    if (!user) {
        set.status = 404;
        return { error: "User not found" };
    }

    const saved = await getUserNotificationPreferencesByUserId({ user_id: userId });
    const preferences = mergePreferencesForUser(saved);

    set.status = 200;
    return {
        user_id: userId,
        categories: NOTIFICATION_CATEGORIES,
        events: NOTIFICATION_EVENTS,
        preferences,
        emails: {
            professional: user.email || "",
            personal: user.personal_email || "",
        },
    };
}

export async function updateUserNotificationPreferences({ params, body, set }) {
    const userId = Number(params.id);
    const user = await getUserById({ id: userId });
    if (!user) {
        set.status = 404;
        return { error: "User not found" };
    }

    const incoming = Array.isArray(body?.preferences) ? body.preferences : null;
    if (!incoming) {
        set.status = 400;
        return { error: "preferences array is required" };
    }

    const normalized = [];
    const seen = new Set();
    for (const item of incoming) {
        const eventKey = String(item?.event_key || "").trim();
        if (!NOTIFICATION_EVENT_KEY_SET.has(eventKey)) {
            set.status = 400;
            return { error: `Unknown notification event: ${eventKey || "(empty)"}` };
        }
        if (seen.has(eventKey)) {
            continue;
        }
        seen.add(eventKey);

        const enabled = !!item.enabled;
        const useProfessional = !!item.use_professional;
        const usePersonal = !!item.use_personal;
        if (enabled && !useProfessional && !usePersonal) {
            set.status = 400;
            return {
                error: `Select at least one email for ${eventKey}, or turn the notification off`,
            };
        }

        normalized.push({
            event_key: eventKey,
            enabled,
            use_professional: useProfessional,
            use_personal: usePersonal,
        });
    }

    for (const event of NOTIFICATION_EVENTS) {
        if (!seen.has(event.key)) {
            const defaults = event.defaultChannels || ["professional"];
            normalized.push({
                event_key: event.key,
                enabled: true,
                use_professional: defaults.includes("professional"),
                use_personal: defaults.includes("personal"),
            });
        }
    }

    await upsertUserNotificationPreferencesBatch({
        user_id: userId,
        preferences: normalized,
    });

    const saved = await getUserNotificationPreferencesByUserId({ user_id: userId });
    set.status = 200;
    return {
        message: "Notification preferences saved",
        preferences: mergePreferencesForUser(saved),
    };
}
