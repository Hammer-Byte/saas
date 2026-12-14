import { filer, logger } from "@hammerbyte/utils";
import {
    getPendingTaskReminders,
    stampTaskReminderSentOn,
} from "../db/task_reminders.js";
import { TASK_STATE_LABELS, TASK_STATES } from "../constants.js";
import { getIstDateTime } from "./date.js";
import {
    NOTIFICATION_EVENT_KEYS,
    resolveNotificationEmailsForUser,
} from "./user_notification_prefs.js";
import transporter from "./transporter.js";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

function publicBaseUrl() {
    return String(Bun.env.PUBLIC_BASE_URL || "https://hammerbyte.co.in").replace(/\/$/, "");
}

function taskUrl(taskId) {
    return `${publicBaseUrl()}/app/tasks/${Number(taskId)}`;
}

function stateLabel(state) {
    return TASK_STATE_LABELS[state] || state || TASK_STATE_LABELS[TASK_STATES.BACKLOG];
}

async function sendTaskReminderEmail({ reminder }) {
    const user = {
        id: reminder.recipient_user_id,
        email: reminder.recipient_email,
        personal_email: reminder.recipient_personal_email,
        full_name: reminder.recipient_full_name,
    };
    const recipients = await resolveNotificationEmailsForUser(
        user,
        NOTIFICATION_EVENT_KEYS.TASK_REMINDER,
    );
    if (!recipients.length) {
        logger.info(
            `task reminder skipped — prefs/no email for user #${reminder.recipient_user_id}`,
        );
        return { sent: false, disabled: true };
    }

    const recipientName =
        reminder.recipient_full_name || reminder.recipient_email || "there";

    const html = filer.prepareTemplated("templates/task_reminder.html", {
        recipient_name: recipientName,
        task_title: reminder.task_title || "—",
        task_state: stateLabel(reminder.task_state),
        task_end_at: reminder.task_end_at || "—",
        remind_at: reminder.remind_at || "—",
        record_id: reminder.task_id,
        task_url: taskUrl(reminder.task_id),
        app_name: "HammerByte",
    });

    for (const recipient of recipients) {
        transporter.transport({
            recipient,
            subject: `Task reminder — ${reminder.task_title || `Task #${reminder.task_id}`}`,
            body: html,
            html_enabled: true,
        });
        logger.info(
            `task reminder queued for ${recipient} (reminder #${reminder.id}, task #${reminder.task_id})`,
        );
    }
    return { sent: true, disabled: false };
}

export async function checkTaskReminders() {
    try {
        const now = getIstDateTime();
        const pending = await getPendingTaskReminders({ now });
        if (!pending.length) {
            return;
        }

        for (const reminder of pending) {
            const result = await sendTaskReminderEmail({ reminder });
            if (!result.sent && !result.disabled) {
                continue;
            }
            await stampTaskReminderSentOn({ id: reminder.id, sent_on: now });
        }
    } catch (error) {
        logger.error(`checkTaskReminders: ${error}`);
    }
}

export function startTaskReminderWatcher() {
    checkTaskReminders().catch((error) => {
        logger.error(`startTaskReminderWatcher initial: ${error}`);
    });
    setInterval(() => {
        checkTaskReminders().catch((error) => {
            logger.error(`startTaskReminderWatcher tick: ${error}`);
        });
    }, CHECK_INTERVAL_MS);
}
