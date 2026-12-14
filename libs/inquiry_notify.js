import { filer, logger } from "@hammerbyte/utils";
import { INQUIRY_STATE_LABELS, INQUIRY_STATES } from "../constants.js";
import { getAllAdminUsers, getUserById } from "../db/users.js";
import {
    NOTIFICATION_EVENT_KEYS,
    loadNotificationPrefsMap,
    resolveNotificationEmailsFromMap,
} from "./user_notification_prefs.js";
import transporter from "./transporter.js";

function publicBaseUrl() {
    return String(Bun.env.PUBLIC_BASE_URL || "https://hammerbyte.co.in").replace(/\/$/, "");
}

function stateLabel(state) {
    return INQUIRY_STATE_LABELS[state] || state || INQUIRY_STATE_LABELS[INQUIRY_STATES.NEW];
}

function displaySource(source) {
    if (!source) return "website";
    return source;
}

async function collectPrefRecipients(users, eventKey) {
    const deliveries = [];
    const seenEmails = new Set();
    for (const user of users || []) {
        if (!user) continue;
        const prefsMap = user.id
            ? await loadNotificationPrefsMap(user.id)
            : new Map();
        const emails = resolveNotificationEmailsFromMap(user, eventKey, prefsMap);
        const name = user.full_name || user.email || "there";
        for (const email of emails) {
            const key = email.toLowerCase();
            if (seenEmails.has(key)) continue;
            seenEmails.add(key);
            deliveries.push({ email, name });
        }
    }
    return deliveries;
}

export async function notifyAdminsNewInquiry({ inquiry }) {
    try {
        const admins = await getAllAdminUsers();
        const recipientUsers = await collectPrefRecipients(
            admins,
            NOTIFICATION_EVENT_KEYS.INQUIRY_NEW_ADMIN,
        );

        if (!recipientUsers.length) {
            logger.info("notifyAdminsNewInquiry: no admin recipients after prefs");
            return;
        }

        const detailUrl = `${publicBaseUrl()}/app/inquiries/${inquiry.id}`;
        for (const recipient of recipientUsers) {
            const html = filer.prepareTemplated("templates/inquiry_new_admin.html", {
                admin_name: recipient.name,
                full_name: inquiry.full_name || "—",
                phone: inquiry.phone || "—",
                email: inquiry.email || "—",
                source: displaySource(inquiry.source),
                record_id: inquiry.id,
                detail_url: detailUrl,
                app_name: "HammerByte",
            });
            transporter.transport({
                recipient: recipient.email,
                subject: `New inquiry #${inquiry.id} — ${inquiry.full_name || inquiry.phone}`,
                body: html,
                html_enabled: true,
            });
        }
        logger.info(`inquiry new-admin email queued for ${recipientUsers.length} admin(s)`);
    } catch (error) {
        logger.error(`notifyAdminsNewInquiry: ${error}`);
    }
}

export function notifyInquireeReceived({ inquiry }) {
    try {
        const recipient = String(inquiry?.email || "").trim();
        if (!recipient) {
            return;
        }

        const html = filer.prepareTemplated("templates/inquiry_received.html", {
            inquiree_name: inquiry.full_name || "there",
            record_id: inquiry.id,
            app_name: "HammerByte",
        });
        transporter.transport({
            recipient,
            subject: "We received your inquiry — HammerByte",
            body: html,
            html_enabled: true,
        });
        logger.info(`inquiry acknowledgement email queued for ${recipient}`);
    } catch (error) {
        logger.error(`notifyInquireeReceived: ${error}`);
    }
}

export async function notifyInquiryAssigned({ inquiry, assigneeUser, assignedByUser }) {
    try {
        const prefsMap = await loadNotificationPrefsMap(assigneeUser?.id);
        const recipients = resolveNotificationEmailsFromMap(
            assigneeUser,
            NOTIFICATION_EVENT_KEYS.INQUIRY_ASSIGNED,
            prefsMap,
        );
        if (!recipients.length) {
            logger.info(
                `notifyInquiryAssigned: skipped for user #${assigneeUser?.id} (prefs/no email)`,
            );
            return;
        }

        const html = filer.prepareTemplated("templates/inquiry_assigned.html", {
            assignee_name: assigneeUser.full_name || assigneeUser.email || "there",
            assigned_by_name:
                assignedByUser?.full_name || assignedByUser?.email || "A teammate",
            full_name: inquiry.full_name || "—",
            phone: inquiry.phone || "—",
            email: inquiry.email || "—",
            state: stateLabel(inquiry.state),
            record_id: inquiry.id,
            detail_url: `${publicBaseUrl()}/app/inquiries/${inquiry.id}`,
            app_name: "HammerByte",
        });
        for (const recipient of recipients) {
            transporter.transport({
                recipient,
                subject: `Inquiry assigned — #${inquiry.id}`,
                body: html,
                html_enabled: true,
            });
            logger.info(
                `inquiry assignment email queued for ${recipient} (inquiry #${inquiry.id})`,
            );
        }
    } catch (error) {
        logger.error(`notifyInquiryAssigned: ${error}`);
    }
}

export async function notifyInquiryMissingFollowup({ inquiry, slot, dueLabel }) {
    try {
        const admins = await getAllAdminUsers();
        const users = [...(admins || [])];

        const assigneeId = Number(inquiry.assignee_user_id);
        if (assigneeId >= 1) {
            const assignee =
                (await getUserById({ id: assigneeId })) ||
                (inquiry.assignee_email
                    ? {
                          id: assigneeId,
                          email: inquiry.assignee_email,
                          personal_email: inquiry.assignee_personal_email,
                          full_name: inquiry.assignee_full_name,
                      }
                    : null);
            if (assignee) {
                users.push(assignee);
            }
        }

        const recipientUsers = await collectPrefRecipients(
            users,
            NOTIFICATION_EVENT_KEYS.INQUIRY_MISSING_FOLLOWUP,
        );

        if (!recipientUsers.length) {
            logger.info(
                `notifyInquiryMissingFollowup: no recipients after prefs (inquiry #${inquiry.id})`,
            );
            return;
        }

        const detailUrl = `${publicBaseUrl()}/app/inquiries/${inquiry.id}`;
        for (const recipient of recipientUsers) {
            const html = filer.prepareTemplated("templates/inquiry_missing_followup.html", {
                recipient_name: recipient.name,
                full_name: inquiry.full_name || "—",
                phone: inquiry.phone || "—",
                slot: String(slot),
                due_label: dueLabel || `day offset for slot ${slot}`,
                record_id: inquiry.id,
                detail_url: detailUrl,
                app_name: "HammerByte",
            });
            transporter.transport({
                recipient: recipient.email,
                subject: `Missing follow-up #${slot} — inquiry #${inquiry.id}`,
                body: html,
                html_enabled: true,
            });
        }
        logger.info(
            `inquiry missing-followup email queued for inquiry #${inquiry.id} slot ${slot}`,
        );
    } catch (error) {
        logger.error(`notifyInquiryMissingFollowup: ${error}`);
    }
}
