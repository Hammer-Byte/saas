import { filer, logger } from "@hammerbyte/utils";
import {
    GEM_TENDER_SCAN_ITEM_OUTCOME_LABELS,
    GEM_TENDER_SCAN_ITEM_TYPE_LABELS,
    GEM_TENDER_SCAN_STATUSES,
    GEM_TENDER_SCAN_STATUS_LABELS,
    GEM_TENDER_SCAN_TYPE_LABELS,
} from "../constants.js";
import { getGemTenderScanRunItemsByRunId } from "../db/gem_tender_scan_run_items.js";
import { getGemTenderScanRunById } from "../db/gem_tender_scan_runs.js";
import { getReadableDate } from "./date.js";
import {
    NOTIFICATION_EVENT_KEYS,
    resolveNotificationEmailsForUser,
} from "./user_notification_prefs.js";
import transporter from "./transporter.js";

const STATUS_COLORS = {
    [GEM_TENDER_SCAN_STATUSES.COMPLETED]: "#15803d",
    [GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS]: "#b45309",
    [GEM_TENDER_SCAN_STATUSES.FAILED]: "#b91c1c",
    [GEM_TENDER_SCAN_STATUSES.STOPPED]: "#4b5563",
};

const MAX_FAILED_TENDERS_PER_SEARCH = 10;

function baseUrl() {
    return String(Bun.env.PUBLIC_BASE_URL || "https://hammerbyte.co.in").replace(/\/$/, "");
}

function esc(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function num(value) {
    return Number(value || 0);
}

function parseDetails(item) {
    try {
        return JSON.parse(item.details || "{}") || {};
    } catch {
        return {};
    }
}

function statCell(label, value, color = "#111827") {
    return `<td style="padding:10px 12px;border:1px solid #e5e7eb;border-radius:8px;text-align:center;">
      <div style="font-size:20px;font-weight:700;color:${color};">${value}</div>
      <div style="font-size:12px;color:#6b7280;">${esc(label)}</div>
    </td>`;
}

function buildStatsHtml(items, run) {
    const sum = (key) => items.reduce((total, item) => total + num(item[key]), 0);
    const failed = sum("failed_count");
    return `<table role="presentation" cellspacing="6" cellpadding="0" style="width:100%;margin:0 0 16px;border-collapse:separate;"><tr>
      ${statCell("New tenders", num(run.tender_count), "#15803d")}
      ${statCell("In scope", sum("in_scope_count"), "#15803d")}
      ${statCell("Out of scope", sum("out_of_scope_count"), "#b45309")}
      ${statCell("Already in DB", sum("skipped_existing_count"))}
      ${statCell("RA skipped", sum("skipped_ra_count"))}
      ${statCell("Failed", failed, failed ? "#b91c1c" : "#111827")}
    </tr></table>`;
}

function buildItemsHtml(items) {
    if (!items.length) {
        return `<p style="color:#6b7280;font-size:14px;">No per-search details were recorded.</p>`;
    }
    const th = (label, align = "left") =>
        `<th style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:${align};font-size:12px;color:#6b7280;">${label}</th>`;
    const td = (content, align = "left", extra = "") =>
        `<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;text-align:${align};font-size:13px;${extra}">${content}</td>`;

    const rows = items
        .map((item) => {
            const outcome = item.outcome || item.status;
            const failed = num(item.failed_count);
            const type = GEM_TENDER_SCAN_ITEM_TYPE_LABELS[item.item_type] || item.item_type;
            const category = item.matched_category_text
                ? `<div style="color:#6b7280;font-size:12px;">GeM category: ${esc(item.matched_category_text)}</div>`
                : "";
            const error = item.error_message
                ? `<div style="color:#b91c1c;font-size:12px;">${esc(item.error_message)}</div>`
                : "";
            return `<tr>
              ${td(`<strong>${esc(item.label)}</strong> <span style="color:#6b7280;">(${esc(type)})</span>${category}${error}`)}
              ${td(esc(GEM_TENDER_SCAN_ITEM_OUTCOME_LABELS[outcome] || outcome || "—"))}
              ${td(num(item.total_records), "right")}
              ${td(num(item.inserted_count), "right", "font-weight:600;color:#15803d;")}
              ${td(num(item.in_scope_count), "right")}
              ${td(num(item.out_of_scope_count), "right")}
              ${td(num(item.skipped_existing_count) + num(item.skipped_ra_count), "right")}
              ${td(failed, "right", failed ? "font-weight:600;color:#b91c1c;" : "")}
            </tr>`;
        })
        .join("");

    return `<table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
      <tr>${th("Search")}${th("Result")}${th("Records", "right")}${th("New", "right")}${th("In scope", "right")}${th("Out of scope", "right")}${th("Skipped", "right")}${th("Failed", "right")}</tr>
      ${rows}
    </table>`;
}

function buildFailedTendersHtml(items) {
    const blocks = [];
    for (const item of items) {
        const failed = parseDetails(item).failed || [];
        if (!failed.length) continue;
        const shown = failed.slice(0, MAX_FAILED_TENDERS_PER_SEARCH);
        const more = num(item.failed_count) - shown.length;
        blocks.push(`<div style="margin-bottom:10px;">
          <div style="font-weight:600;font-size:13px;">${esc(item.label)} — ${num(item.failed_count)} failed</div>
          <ul style="margin:4px 0 0;padding-left:18px;font-size:13px;color:#374151;">
            ${shown.map((t) => `<li>${esc(t.tender_id)} — ${esc(t.error || "Unknown error")}</li>`).join("")}
            ${more > 0 ? `<li style="color:#6b7280;">…and ${more} more (see History)</li>` : ""}
          </ul>
        </div>`);
    }
    if (!blocks.length) return "";
    return `<h3 style="margin:20px 0 8px;font-size:15px;color:#b91c1c;">Failed tenders</h3>${blocks.join("")}`;
}

function buildSubject(run) {
    const id = `GEM scan #${run.id}`;
    const added = num(run.tender_count);
    switch (run.status) {
        case GEM_TENDER_SCAN_STATUSES.COMPLETED:
            return `${id} completed — ${added} new tender(s)`;
        case GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS:
            return `${id} completed with errors — ${added} new tender(s)`;
        case GEM_TENDER_SCAN_STATUSES.STOPPED:
            return `${id} stopped — ${added} new tender(s) added before stopping`;
        case GEM_TENDER_SCAN_STATUSES.FAILED:
            return `${id} failed`;
        default:
            return `${id} ${GEM_TENDER_SCAN_STATUS_LABELS[run.status] || run.status}`;
    }
}

/**
 * Email the result summary of a finished scan run to the user who started it.
 * Never throws; a mail problem must not affect the scan result.
 */
export async function notifyGemScanFinished({ runId }) {
    try {
        const run = await getGemTenderScanRunById({ id: Number(runId) });
        if (!run) return;

        const starterUser = {
            id: run.created_by,
            email: run.created_by_email,
            personal_email: run.created_by_personal_email,
            full_name: run.created_by_name,
        };
        const recipients = await resolveNotificationEmailsForUser(
            starterUser,
            NOTIFICATION_EVENT_KEYS.GEM_SCAN_FINISHED,
        );
        if (!recipients.length) {
            logger.info(
                `gem scan #${run.id}: no starter recipients after prefs, summary not sent`,
            );
            return;
        }

        const items = await getGemTenderScanRunItemsByRunId({ run_id: run.id });
        const status = run.status;
        const typeLabel = GEM_TENDER_SCAN_TYPE_LABELS[run.scan_type] || run.scan_type || "Scan";
        const rangeLabel =
            run.date_start || run.date_end
                ? ` (${run.date_start || "—"} → ${run.date_end || "—"})`
                : "";
        const injects = {
            recipient_name: esc(run.created_by_name || recipients[0]),
            run_id: String(run.id),
            scan_type: esc(`${typeLabel}${rangeLabel}`),
            status_label: esc(GEM_TENDER_SCAN_STATUS_LABELS[status] || status),
            status_color: STATUS_COLORS[status] || "#374151",
            started_on: esc(getReadableDate("DD/MM/YYYY HH:mm:ss", run.started_on) || "—"),
            finished_on: esc(getReadableDate("DD/MM/YYYY HH:mm:ss", run.finished_on) || "—"),
            summary: esc(run.error_message || "—"),
            stats_html: buildStatsHtml(items, run),
            items_html: buildItemsHtml(items),
            failed_html: buildFailedTendersHtml(items),
            view_url: `${baseUrl()}/app/gem-tender-scan-history?open=${run.id}`,
            app_name: "HammerByte",
        };
        // prepareTemplated uses String.replace, so "$" in values (errors, keywords) must be doubled.
        const html = filer.prepareTemplated(
            "templates/gem_scan_summary.html",
            Object.fromEntries(
                Object.entries(injects).map(([key, value]) => [
                    key,
                    String(value).replace(/\$/g, "$$$$"),
                ]),
            ),
        );

        for (const recipient of recipients) {
            transporter.transport({
                recipient,
                subject: buildSubject(run),
                body: html,
                html_enabled: true,
            });
            logger.info(`gem scan #${run.id} summary emailed to ${recipient} (${status})`);
        }
    } catch (error) {
        logger.error(`notifyGemScanFinished: ${error}`);
    }
}
