import { addIstCalendarDays, getIstDate } from "./date.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Default scan window: start = today (IST), end = today + 10 days. */
export function defaultGemScanDateRange(now = new Date()) {
    const today = getIstDate(now);
    const target = addIstCalendarDays(today, 10);
    return { start: today, end: target };
}

/**
 * Format for GeM Advance Search datepickers.
 * Live GeM uses jQuery UI dateFormat "yy-mm-dd" on #from_date_bid / #to_date_bid.
 */
export function toGemDisplayDate(dateKey) {
    if (!DATE_RE.test(String(dateKey || ""))) return null;
    return String(dateKey);
}

/**
 * Validate and normalize a scan date range.
 * @returns {{ ok: true, start: string, end: string } | { ok: false, error: string }}
 */
export function parseGemScanDateRange({ start, end } = {}) {
    const startKey = String(start || "").trim();
    const endKey = String(end || "").trim();
    if (!DATE_RE.test(startKey) || !DATE_RE.test(endKey)) {
        return { ok: false, error: "Start and end dates must be YYYY-MM-DD" };
    }
    if (startKey > endKey) {
        return { ok: false, error: "Start date must be on or before end date" };
    }
    return { ok: true, start: startKey, end: endKey };
}

/** Milliseconds until the next 00:00:00 Asia/Kolkata. */
export function msUntilNextIstMidnight(now = new Date()) {
    const instant = now instanceof Date ? now : new Date(now);
    const today = getIstDate(instant);
    const tomorrow = addIstCalendarDays(today, 1);
    // Interpret tomorrow 00:00 IST as an absolute instant via offset +05:30.
    const targetMs = Date.parse(`${tomorrow}T00:00:00+05:30`);
    const wait = targetMs - instant.getTime();
    return wait > 0 ? wait : wait + 24 * 60 * 60 * 1000;
}
