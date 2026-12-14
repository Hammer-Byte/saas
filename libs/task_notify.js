import { filer, logger } from "@hammerbyte/utils";
import { TASK_PRIORITY_LABELS, TASK_STATE_LABELS, TASK_STATES } from "../constants.js";
import {
    NOTIFICATION_EVENT_KEYS,
    resolveNotificationEmailsForUser,
} from "./user_notification_prefs.js";
import transporter from "./transporter.js";

function publicBaseUrl() {
    return String(Bun.env.PUBLIC_BASE_URL || "https://hammerbyte.co.in").replace(/\/$/, "");
}

function taskUrl(taskId) {
    return `${publicBaseUrl()}/app/tasks/${Number(taskId)}`;
}

function stateLabel(state) {
    return TASK_STATE_LABELS[state] || state || TASK_STATE_LABELS[TASK_STATES.BACKLOG];
}

function priorityLabel(priority) {
    return TASK_PRIORITY_LABELS[priority] || priority || "—";
}

export async function notifyTaskAssigned({ task, assigneeUser, assignedByUser }) {
    try {
        const recipients = await resolveNotificationEmailsForUser(
            assigneeUser,
            NOTIFICATION_EVENT_KEYS.TASK_ASSIGNED,
        );
        if (!recipients.length) {
            logger.info(
                `notifyTaskAssigned: skipped for user #${assigneeUser?.id} (prefs/no email)`,
            );
            return;
        }

        const assigneeName = assigneeUser.full_name || assigneeUser.email || "there";
        const assignedByName =
            assignedByUser?.full_name || assignedByUser?.email || "A teammate";

        const html = filer.prepareTemplated("templates/task_assigned.html", {
            assignee_name: assigneeName,
            assigned_by_name: assignedByName,
            task_title: task.title || "—",
            task_state: stateLabel(task.state),
            task_priority: priorityLabel(task.priority),
            task_end_at: task.end_at || "—",
            record_id: task.id,
            task_url: taskUrl(task.id),
            app_name: "HammerByte",
        });

        for (const recipient of recipients) {
            transporter.transport({
                recipient,
                subject: `Task assigned — ${task.title || `#${task.id}`}`,
                body: html,
                html_enabled: true,
            });
            logger.info(
                `task assignment email queued for ${recipient} (task #${task.id})`,
            );
        }
    } catch (error) {
        logger.error(`notifyTaskAssigned: ${error}`);
    }
}

export async function notifyTaskOverdue({ task, recipientUser, reasonLabel }) {
    try {
        const recipients = await resolveNotificationEmailsForUser(
            recipientUser,
            NOTIFICATION_EVENT_KEYS.TASK_OVERDUE,
        );
        if (!recipients.length) {
            logger.info(
                `notifyTaskOverdue: skipped for user #${recipientUser?.id} (prefs/no email)`,
            );
            // Treat as handled so the overdue watcher stamps and does not retry every tick.
            return true;
        }

        const recipientName =
            recipientUser?.full_name || recipientUser?.email || "there";

        const html = filer.prepareTemplated("templates/task_overdue_alert.html", {
            recipient_name: recipientName,
            task_title: task.title || "—",
            task_state: stateLabel(task.state),
            task_priority: priorityLabel(task.priority),
            task_end_at: task.end_at || "—",
            overdue_reason: reasonLabel || "Timeline or sprint week has passed",
            record_id: task.id,
            task_url: taskUrl(task.id),
            app_name: "HammerByte",
        });

        for (const recipient of recipients) {
            transporter.transport({
                recipient,
                subject: `Overdue task — ${task.title || `#${task.id}`}`,
                body: html,
                html_enabled: true,
            });
            logger.info(`task overdue alert queued for ${recipient} (task #${task.id})`);
        }
        return true;
    } catch (error) {
        logger.error(`notifyTaskOverdue: ${error}`);
        return false;
    }
}

export async function notifyTaskReviewRequested({ task, reviewerUser, requestedByUser }) {
    try {
        const recipients = await resolveNotificationEmailsForUser(
            reviewerUser,
            NOTIFICATION_EVENT_KEYS.TASK_REVIEW_REQUESTED,
        );
        if (!recipients.length) {
            logger.info(
                `notifyTaskReviewRequested: skipped for user #${reviewerUser?.id} (prefs/no email)`,
            );
            return;
        }

        const reviewerName = reviewerUser.full_name || reviewerUser.email || "there";
        const requestedByName =
            requestedByUser?.full_name || requestedByUser?.email || "A teammate";

        const html = filer.prepareTemplated("templates/task_review_requested.html", {
            reviewer_name: reviewerName,
            requested_by_name: requestedByName,
            task_title: task.title || "—",
            task_state: stateLabel(task.state),
            task_priority: priorityLabel(task.priority),
            task_end_at: task.end_at || "—",
            assignee_name: task.assignee_full_name || task.assignee_email || "—",
            record_id: task.id,
            task_url: taskUrl(task.id),
            app_name: "HammerByte",
        });

        for (const recipient of recipients) {
            transporter.transport({
                recipient,
                subject: `Review requested — ${task.title || `#${task.id}`}`,
                body: html,
                html_enabled: true,
            });
            logger.info(
                `task review email queued for ${recipient} (task #${task.id})`,
            );
        }
    } catch (error) {
        logger.error(`notifyTaskReviewRequested: ${error}`);
    }
}
