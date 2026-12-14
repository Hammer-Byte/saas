import { filer, logger } from "@hammerbyte/utils";
import { GEM_TENDER_STAGE_LABELS } from "../constants.js";
import { getAllSuperAdminUsers } from "../db/users.js";
import { getReadableDate } from "./date.js";
import {
    NOTIFICATION_EVENT_KEYS,
    loadNotificationPrefsMap,
    resolveNotificationEmailsForUser,
    resolveNotificationEmailsFromMap,
} from "./user_notification_prefs.js";
import transporter from "./transporter.js";

function stageLabel(stage) {
    return GEM_TENDER_STAGE_LABELS[stage] || "No stage";
}

export async function notifyGemTenderAssigned({
    tender,
    assigneeUser,
    assignedByUser,
}) {
    try {
        const recipients = await resolveNotificationEmailsForUser(
            assigneeUser,
            NOTIFICATION_EVENT_KEYS.GEM_ASSIGNMENT,
        );
        if (!recipients.length) {
            logger.info(
                `notifyGemTenderAssigned: skipped for user #${assigneeUser?.id} (prefs/no email)`,
            );
            return;
        }

        const assigneeName = assigneeUser.full_name || assigneeUser.email || "there";
        const assignedByName =
            assignedByUser?.full_name || assignedByUser?.email || "A teammate";

        const html = filer.prepareTemplated("templates/gem_tender_assigned.html", {
            assignee_name: assigneeName,
            assigned_by_name: assignedByName,
            tender_id: tender.tender_id || "—",
            category_group_name: tender.category_group_name || "—",
            stage: stageLabel(tender.stage),
            end_date_time:
                getReadableDate("DD/MM/YYYY HH:mm:ss", tender.end_date_time) || "—",
            record_id: tender.id,
            app_name: "HammerByte",
        });

        for (const recipient of recipients) {
            transporter.transport({
                recipient,
                subject: `GEM tender assigned — ${tender.tender_id || `#${tender.id}`}`,
                body: html,
                html_enabled: true,
            });
            logger.info(
                `gem tender assignment email queued for ${recipient} (tender #${tender.id})`,
            );
        }
    } catch (error) {
        logger.error(`notifyGemTenderAssigned: ${error}`);
    }
}

export async function notifyGemTendersBulkAssigned({
    tenders,
    assigneeUser,
    assignedByUser,
}) {
    try {
        const list = Array.isArray(tenders) ? tenders.filter(Boolean) : [];
        if (!list.length) return;

        const recipients = await resolveNotificationEmailsForUser(
            assigneeUser,
            NOTIFICATION_EVENT_KEYS.GEM_ASSIGNMENT,
        );
        if (!recipients.length) {
            logger.info(
                `notifyGemTendersBulkAssigned: skipped for user #${assigneeUser?.id} (prefs/no email)`,
            );
            return;
        }

        const assigneeName = assigneeUser.full_name || assigneeUser.email || "there";
        const assignedByName =
            assignedByUser?.full_name || assignedByUser?.email || "A teammate";

        const rowsHtml = list
            .map((tender) => {
                const tenderId = tender.tender_id || `#${tender.id}`;
                const endAt =
                    getReadableDate("DD/MM/YYYY HH:mm:ss", tender.end_date_time) || "—";
                const stage = stageLabel(tender.stage);
                return `<div style="padding:8px 0;border-bottom:1px solid #eef2f7;">
      <div><strong>${tenderId}</strong></div>
      <div style="color:#6b7280;font-size:13px;">Stage: ${stage} · End: ${endAt}</div>
    </div>`;
            })
            .join("");

        const html = filer.prepareTemplated("templates/gem_tender_bulk_assigned.html", {
            assignee_name: assigneeName,
            assigned_by_name: assignedByName,
            tender_count: String(list.length),
            tenders_html: rowsHtml,
            app_name: "HammerByte",
        });

        for (const recipient of recipients) {
            transporter.transport({
                recipient,
                subject: `GEM tenders assigned — ${list.length} tender(s)`,
                body: html,
                html_enabled: true,
            });
            logger.info(
                `gem tender bulk assignment email queued for ${recipient} (${list.length} tender(s))`,
            );
        }
    } catch (error) {
        logger.error(`notifyGemTendersBulkAssigned: ${error}`);
    }
}

export async function notifyGemTenderQuoteRequested({
    tender,
    requestedByUser,
    assigneeUser,
}) {
    try {
        const superAdmins = await getAllSuperAdminUsers();
        const deliveries = [];
        const seenEmails = new Set();

        const pushUser = async (user) => {
            if (!user?.id && !user?.email) return;
            const prefsMap = user?.id
                ? await loadNotificationPrefsMap(user.id)
                : null;
            const emails = prefsMap
                ? resolveNotificationEmailsFromMap(
                      user,
                      NOTIFICATION_EVENT_KEYS.GEM_QUOTE_REQUESTED,
                      prefsMap,
                  )
                : await resolveNotificationEmailsForUser(
                      user,
                      NOTIFICATION_EVENT_KEYS.GEM_QUOTE_REQUESTED,
                  );
            const name = user?.full_name || user?.email || "there";
            for (const email of emails) {
                const key = email.toLowerCase();
                if (seenEmails.has(key)) continue;
                seenEmails.add(key);
                deliveries.push({ email, name });
            }
        };

        for (const admin of superAdmins || []) {
            await pushUser(admin);
        }
        if (assigneeUser) {
            await pushUser(assigneeUser);
        }

        if (!deliveries.length) {
            logger.info(
                "notifyGemTenderQuoteRequested: no recipients after prefs",
            );
            return;
        }

        const requestedByName =
            requestedByUser?.full_name || requestedByUser?.email || "A teammate";
        const assigneeName = assigneeUser
            ? assigneeUser.full_name || assigneeUser.email || `User #${assigneeUser.id}`
            : "Unassigned";

        for (const recipient of deliveries) {
            const html = filer.prepareTemplated("templates/gem_tender_quote_request.html", {
                recipient_name: recipient.name,
                requested_by_name: requestedByName,
                assignee_name: assigneeName,
                tender_id: tender.tender_id || "—",
                category_group_name: tender.category_group_name || "—",
                end_date_time:
                    getReadableDate("DD/MM/YYYY HH:mm:ss", tender.end_date_time) ||
                    "—",
                record_id: tender.id,
                app_name: "HammerByte",
            });

            transporter.transport({
                recipient: recipient.email,
                subject: `Quote requested — GEM tender ${tender.tender_id || `#${tender.id}`}`,
                body: html,
                html_enabled: true,
            });
        }

        logger.info(
            `gem tender quote request emailed to ${deliveries.length} recipient(s) (tender #${tender.id})`,
        );
    } catch (error) {
        logger.error(`notifyGemTenderQuoteRequested: ${error}`);
    }
}
