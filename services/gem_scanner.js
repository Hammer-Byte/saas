import { GEM_TENDER_SCAN_TYPES } from "../constants.js";
import { getUserContextById } from "./authentication.js";
import { createGemScanAiSink } from "./gem_scan_ai_sink.js";
import { getAllActiveGemSearchKeywordGroups } from "../db/gem_tender_category_search_keywords.js";
import { canUseGemTenders } from "./gem_tenders.js";
import {
    createGemTenderScanRun,
    createGemTenderScanRunTrigger,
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
    triggeredBy = null,
    triggerSource = "manual",
    categoryIds = null,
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

    // The scan searches every active category's search keywords, so there must be at least one.
    const selectedCategoryIds = Array.isArray(categoryIds) && categoryIds.length ? categoryIds.map(Number) : null;
    const keywordGroups = await getAllActiveGemSearchKeywordGroups({ category_ids: selectedCategoryIds });
    if (keywordGroups === null) {
        return { ok: false, error: "Could not load the category search keywords" };
    }
    if (!keywordGroups.length) {
        return {
            ok: false,
            error: selectedCategoryIds
                ? "None of the selected categories is active with a search keyword."
                : "No active category has a search keyword. Add search keywords to a category first.",
        };
    }

    // One run per category (its own keywords, its own Stop button); they run one after another.
    const categoryRuns = new Map();
    for (const group of keywordGroups) {
        for (const category of group.categories) {
            if (!categoryRuns.has(category.id)) {
                categoryRuns.set(category.id, { id: category.id, name: category.name, keywordCount: 0 });
            }
            categoryRuns.get(category.id).keywordCount += 1;
        }
    }

    const runs = [];
    for (const category of categoryRuns.values()) {
        const runId = await createGemTenderScanRun({
            keyword_count: category.keywordCount,
            created_by: actorId,
            scan_type: GEM_TENDER_SCAN_TYPES.DATE_RANGE,
            date_start: parsed.start,
            date_end: parsed.end,
        });
        if (!runId) continue;
        await createGemTenderScanRunTrigger({
            run_id: runId,
            triggered_by: Number(triggeredBy) >= 1 ? Number(triggeredBy) : null,
            source: triggerSource,
        });
        const job = enqueueGemScanJob({
            runId,
            dateRange: { start: parsed.start, end: parsed.end },
            createdBy: actorId,
            createAiSink: createGemScanAiSink,
            categoryIds: [category.id],
        });
        if (job) runs.push({ runId, jobId: job.id, categoryName: category.name });
    }
    if (!runs.length) {
        return { ok: false, error: "Failed to queue the GeM scan" };
    }

    return {
        ok: true,
        runId: runs[0].runId,
        jobId: runs[0].jobId,
        runIds: runs.map((run) => run.runId),
        categoryNames: runs.map((run) => run.categoryName),
        start: parsed.start,
        end: parsed.end,
        run: await getGemTenderScanRunById({ id: runs[0].runId }),
    };
}

/**
 * "Run as": the user a scan is recorded under. Returns { userId } or { error }.
 * No run_as_user_id (or the caller's own id) means the caller.
 */
async function resolveGemScanRunAs({ runAsUserId, currentUser }) {
    if (!runAsUserId || Number(runAsUserId) === Number(currentUser.id)) {
        return { userId: currentUser.id };
    }
    const runAsUser = await getUserContextById({ id: runAsUserId });
    if (!runAsUser) return { error: "The user chosen to run as is not an active user" };
    if (!canUseGemTenders(runAsUser)) {
        return { error: `${runAsUser.full_name || runAsUser.email} cannot work on GEM tenders` };
    }
    return { userId: runAsUser.id };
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

    // "Run as": the scan counts as started by the chosen user (History, tender activity, summary email).
    const runAs = await resolveGemScanRunAs({ runAsUserId: body?.run_as_user_id, currentUser });
    if (runAs.error) {
        set.status = 400;
        return { error: runAs.error, processing: false };
    }
    const actorId = runAs.userId;

    const defaults = defaultGemScanDateRange();
    const queued = await enqueueGemDateRangeScan({
        start: body?.start || defaults.start,
        end: body?.end || defaults.end,
        createdBy: actorId,
        triggeredBy: currentUser.id,
        triggerSource: "manual",
        categoryIds: body?.category_ids,
    });

    if (!queued.ok) {
        set.status = 400;
        return { error: queued.error, processing: false };
    }

    set.status = 202;
    return {
        message:
            queued.runIds.length === 1
                ? `Scan queued for ${queued.categoryNames[0]} (${queued.start} → ${queued.end})`
                : `${queued.runIds.length} scans queued, one per category: ${queued.categoryNames.join(", ")} (${queued.start} → ${queued.end})`,
        processing: true,
        start: queued.start,
        end: queued.end,
        job_id: queued.jobId,
        run_ids: queued.runIds,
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
        // The saved user the automatic scan runs as (null until someone saves the schedule).
        run_as_user_id: Number(setting.updated_by) >= 1 ? Number(setting.updated_by) : null,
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
    const runAs = await resolveGemScanRunAs({ runAsUserId: body.run_as_user_id, currentUser });
    if (runAs.error) {
        set.status = 400;
        return { error: runAs.error };
    }
    // The saved user is the one automatic scans run as (kept in updated_by).
    await updateGemScanAutoSettingById({
        enabled: body.enabled,
        interval_hours: body.interval_hours,
        updated_by: runAs.userId,
    });
    set.status = 200;
    return {
        message: body.enabled
            ? `Automatic scan saved: every ${body.interval_hours} hour(s)`
            : "Automatic scan switched off",
        settings: toPublicGemScanAutoSettings(await getGemScanAutoSetting()),
    };
}
