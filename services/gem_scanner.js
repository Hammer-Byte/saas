import { GEM_TENDER_SCAN_TYPES } from "../constants.js";
import {
    createGemTenderScanRun,
    getGemTenderScanRunById,
    hasActiveDateRangeGemScanRun,
} from "../db/gem_tender_scan_runs.js";
import {
    getGemScanAutoSetting,
    updateGemScanAutoSettingById,
} from "../db/gem_scan_auto_settings.js";
import { getAllSuperAdminUsers, getUserByEmail } from "../db/users.js";
import {
    defaultGemScanDateRange,
    parseGemScanDateRange,
} from "../libs/gem_scan_dates.js";
import { enqueueGemScanJob } from "../libs/gem_scan_runner.js";
import {
    GEM_SCANNER_FEATURES,
    requireGemScannerAuthority,
} from "./gem_scanner_access.js";

async function requireScannerAuthority({ cookie, set }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.START_SCAN],
    });
}

/** Actor for scheduled scans when nobody saved the schedule: first super admin, else the seeded support user. */
export async function resolveGemScanSystemUserId() {
    const supers = await getAllSuperAdminUsers();
    if (supers?.[0]?.id) return Number(supers[0].id);
    const support = await getUserByEmail({ email: "support@hammerbyte.co.in" });
    return support?.id ? Number(support.id) : null;
}

/**
 * Queue a date-range Advance Search scan (started manually from Scanner → Categories).
 * @param {{ start?: string, end?: string, createdBy?: number|null }} args
 */
export async function enqueueGemDateRangeScan({
    start = null,
    end = null,
    createdBy = null,
    skipIfActive = false,
} = {}) {
    const defaults = defaultGemScanDateRange();
    const parsed = parseGemScanDateRange({
        start: start || defaults.start,
        end: end || defaults.end,
    });
    if (!parsed.ok) {
        return { ok: false, error: parsed.error };
    }

    if (skipIfActive && (await hasActiveDateRangeGemScanRun())) {
        return { ok: false, error: "A date-range scan is already queued or running", skipped: true };
    }

    const actorId = Number(createdBy) >= 1 ? Number(createdBy) : null;
    if (!(actorId >= 1)) {
        return { ok: false, error: "Scan starter user is required" };
    }

    const runId = await createGemTenderScanRun({
        keyword_count: 1,
        created_by: actorId,
        scan_type: GEM_TENDER_SCAN_TYPES.DATE_RANGE,
        date_start: parsed.start,
        date_end: parsed.end,
    });
    if (!runId) {
        return { ok: false, error: "Failed to create scan run" };
    }

    const job = enqueueGemScanJob({
        runId,
        dateRange: { start: parsed.start, end: parsed.end },
        createdBy: actorId,
    });
    if (!job) {
        return { ok: false, error: "Failed to queue GeM scan" };
    }

    return {
        ok: true,
        runId,
        jobId: job.id,
        start: parsed.start,
        end: parsed.end,
        run: await getGemTenderScanRunById({ id: runId }),
    };
}

/** Manual Scan button: body { start, end } YYYY-MM-DD (defaults today+10 IST). */
export async function startGemScannerScan({ body, cookie, set }) {
    const currentUser = await requireScannerAuthority({ cookie, set });
    if (!currentUser) {
        return {
            error: set.status === 401 ? "Unauthorized" : "Missing authority",
            processing: false,
        };
    }

    const defaults = defaultGemScanDateRange();
    const queued = await enqueueGemDateRangeScan({
        start: body?.start || defaults.start,
        end: body?.end || defaults.end,
        createdBy: currentUser.id,
    });

    if (!queued.ok) {
        set.status = 400;
        return { error: queued.error, processing: false };
    }

    set.status = 202;
    return {
        message: `Date-range scan queued (${queued.start} → ${queued.end})`,
        processing: true,
        start: queued.start,
        end: queued.end,
        job_id: queued.jobId,
        run: queued.run,
    };
}

export const MAX_AUTO_SCAN_INTERVAL_HOURS = 24 * 14;

export function toPublicGemScanAutoSettings(setting) {
    const intervalHours = Number(setting.interval_hours) || 24;
    const last = Number(setting.last_started_ms);
    return {
        enabled: !!Number(setting.enabled),
        interval_hours: intervalHours,
        last_started_ms: last > 0 ? last : null,
        next_run_ms: Number(setting.enabled) && last > 0 ? last + intervalHours * 3600000 : null,
    };
}

export async function getGemScanAutoSettings({ cookie, set }) {
    const currentUser = await requireScannerAuthority({ cookie, set });
    if (!currentUser) return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    set.status = 200;
    return { settings: toPublicGemScanAutoSettings(await getGemScanAutoSetting()) };
}

export async function updateGemScanAutoSettings({ body, cookie, set }) {
    const currentUser = await requireScannerAuthority({ cookie, set });
    if (!currentUser) return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    if (body.interval_hours < 1 || body.interval_hours > MAX_AUTO_SCAN_INTERVAL_HOURS) {
        set.status = 400;
        return { error: `Interval must be between 1 and ${MAX_AUTO_SCAN_INTERVAL_HOURS} hours` };
    }
    await updateGemScanAutoSettingById({
        enabled: body.enabled,
        interval_hours: body.interval_hours,
        updated_by: currentUser.id,
    });
    set.status = 200;
    return {
        message: body.enabled
            ? `Automatic scan saved: every ${body.interval_hours} hour(s)`
            : "Automatic scan switched off",
        settings: toPublicGemScanAutoSettings(await getGemScanAutoSetting()),
    };
}
