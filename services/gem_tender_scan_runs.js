import { GEM_TENDER_SCAN_STATUSES, GEM_TENDER_SCAN_TYPES } from "../constants.js";
import {
    getGemTenderAiBatchByRunId,
    getGemTenderAiBatchBySourceRunId,
    getGemTenderAiBatchItemsByRunId,
} from "../db/gem_tender_ai_batches.js";
import { getGemTenderRowIdsByTenderIds } from "../db/gem_tenders.js";
import { resetGemTenderScanAgentRunByRunId } from "../db/gem_tender_scan_agent_runs.js";
import {
    closeUnfinishedGemTenderScanRunItems,
    getGemTenderScanRunItemsByRunId,
    resetGemTenderScanRunItemsByRunId,
} from "../db/gem_tender_scan_run_items.js";
import {
    getAllGemTenderScanRuns,
    getGemTenderScanRunById,
    resetGemTenderScanRunById,
    updateGemTenderScanRunById,
} from "../db/gem_tender_scan_runs.js";
import { getIstDate, getIstDateTime, parseQueryDate } from "../libs/date.js";
import {
    GEM_SCANNER_FEATURES,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

const EMPTY_DETAILS = {
    inserted: [],
    failed: [],
    existing: [],
    ra: [],
    skipped: [],
    skipped_count: 0,
    current: null,
    rows: [],
    category_counts: {},
};

function parseItemDetails(item) {
    try {
        return { ...EMPTY_DETAILS, ...(JSON.parse(item.details || "{}") || {}) };
    } catch {
        return { ...EMPTY_DETAILS };
    }
}

/** History date range from the query string. Defaults to today (IST) so the page stays light. */
export function resolveGemScanHistoryRange(query = {}) {
    const today = getIstDate();
    let from = parseQueryDate(query?.from) || parseQueryDate(query?.to) || today;
    let to = parseQueryDate(query?.to) || parseQueryDate(query?.from) || today;
    if (from > to) [from, to] = [to, from];
    return { from, to };
}

/** Comma separated run ids (?include=3,5) that must stay in the list even outside the range. */
function parseGemScanIncludeIds(value) {
    return [
        ...new Set(
            String(value ?? "")
                .split(",")
                .map(Number)
                .filter((id) => Number.isInteger(id) && id >= 1),
        ),
    ].slice(0, 50);
}

/** Scan history is part of the Scanner page (USE_PAGE_GEM_CATEGORIES). */
export async function getGemTenderScanRuns({ cookie, set, query }) {
    if (!(await requireGemScannerAuthority({ cookie, set }))) return scannerAuthError(set);
    const range = resolveGemScanHistoryRange(query);
    set.status = 200;
    return {
        ...range,
        runs: await getAllGemTenderScanRuns({
            ...range,
            includeIds: parseGemScanIncludeIds(query?.include),
        }),
    };
}

/** Model, settings snapshot and per-tender results of an AI analysis run. */
async function buildAiRunPayload(run) {
    const batch = await getGemTenderAiBatchByRunId({ run_id: run.id });
    let settings = null;
    try {
        settings = JSON.parse(batch?.settings_json || "null");
    } catch {
        settings = null;
    }
    return {
        model: batch?.model || null,
        settings,
        items: await getGemTenderAiBatchItemsByRunId({ run_id: run.id }),
    };
}

/** One run with its per-search results (shown inline on the history page). */
export async function getGemTenderScanRun({ params, cookie, set }) {
    if (!(await requireGemScannerAuthority({ cookie, set }))) return scannerAuthError(set);

    const run = await getGemTenderScanRunById({ id: params.id });
    if (!run) {
        set.status = 404;
        return { error: "Scan run not found" };
    }
    if (run.scan_type === GEM_TENDER_SCAN_TYPES.AI_ANALYSIS) {
        set.status = 200;
        return { run, items: [], ai: await buildAiRunPayload(run) };
    }
    const items = (await getGemTenderScanRunItemsByRunId({ run_id: run.id })).map((item) => ({
        ...item,
        details: parseItemDetails(item),
    }));
    // Tender entries get the tender page id so History can link to them.
    const LINKED_KINDS = ["inserted", "existing", "failed"];
    const rowIds = await getGemTenderRowIdsByTenderIds({
        tender_ids: items.flatMap((item) =>
            LINKED_KINDS.flatMap((kind) => (item.details?.[kind] || []).map((entry) => entry?.tender_id)),
        ),
    });
    const rowIdsForRows = await getGemTenderRowIdsByTenderIds({
        tender_ids: items.flatMap((item) => (item.details?.rows || []).map((row) => row?.tender_id)),
    });
    for (const item of items) {
        for (const row of item.details?.rows || []) {
            row.row_id = rowIdsForRows.get(String(row?.tender_id)) || null;
        }
        for (const kind of LINKED_KINDS) {
            for (const entry of item.details?.[kind] || []) {
                entry.row_id = rowIds.get(String(entry?.tender_id)) || null;
            }
        }
    }
    // The AI results of the tenders this run added are recorded on the run itself; older runs had a separate AI run.
    let aiRun = null;
    if (await getGemTenderAiBatchByRunId({ run_id: run.id })) {
        aiRun = { run, ai: await buildAiRunPayload(run) };
    } else {
        const legacyBatch = await getGemTenderAiBatchBySourceRunId({ source_run_id: run.id });
        const legacyRun = legacyBatch ? await getGemTenderScanRunById({ id: legacyBatch.run_id }) : null;
        if (legacyRun) aiRun = { run: legacyRun, ai: await buildAiRunPayload(legacyRun) };
    }
    set.status = 200;
    return { run, items, ai_run: aiRun };
}

const STOPPABLE_STATUSES = [
    GEM_TENDER_SCAN_STATUSES.QUEUED,
    GEM_TENDER_SCAN_STATUSES.RUNNING,
    GEM_TENDER_SCAN_STATUSES.STOPPING,
];

// AI analysis runs are started from the AI analysis tab, GeM scans from the Scan button.
const stopFeatureOf = (run) =>
    run.scan_type === GEM_TENDER_SCAN_TYPES.AI_ANALYSIS ? GEM_SCANNER_FEATURES.AI_MODEL : GEM_SCANNER_FEATURES.START_SCAN;

/**
 * Stops one scan. A queued scan has no agent yet: it stops at once. A running one is told on the agent's next report.
 * Returns true when it stopped at once, false when it is now stopping.
 */
async function stopGemTenderScanRunNow(run) {
    if (run.status !== GEM_TENDER_SCAN_STATUSES.QUEUED) {
        if (run.status !== GEM_TENDER_SCAN_STATUSES.STOPPING) {
            await updateGemTenderScanRunById({ id: run.id, status: GEM_TENDER_SCAN_STATUSES.STOPPING });
        }
        return false;
    }
    const now = getIstDateTime();
    await updateGemTenderScanRunById({
        id: run.id,
        status: GEM_TENDER_SCAN_STATUSES.STOPPED,
        error_message: "Stopped by user before an agent picked it up",
        finished_on: now,
    });
    await closeUnfinishedGemTenderScanRunItems({ run_id: run.id, finished_on: now });
    return true;
}

/** Ask a queued or running scan to stop; what it already added is kept. */
export async function stopGemTenderScanRun({ params, cookie, set }) {
    const run = await getGemTenderScanRunById({ id: params.id });
    if (!run) {
        set.status = 404;
        return { error: "Scan run not found" };
    }
    if (!(await requireGemScannerAuthority({ cookie, set, all: [stopFeatureOf(run)] }))) {
        return scannerAuthError(set);
    }
    if (!STOPPABLE_STATUSES.includes(run.status)) {
        set.status = 409;
        return { error: "This scan has already finished" };
    }

    const stoppedAtOnce = await stopGemTenderScanRunNow(run);
    set.status = 202;
    return {
        message: stoppedAtOnce
            ? "Scan stopped."
            : "Stopping the scan. The agent stops after the tender it is working on; tenders already added are kept.",
        run: await getGemTenderScanRunById({ id: run.id }),
    };
}

/** Stop several scans at once (the checkboxes on the History page). Scans that cannot be stopped are reported, not fatal. */
export async function stopGemTenderScanRuns({ body, cookie, set }) {
    const allowed = new Map();
    const stopped = [];
    const stopping = [];
    const skipped = [];
    for (const id of [...new Set(body.ids)]) {
        const run = await getGemTenderScanRunById({ id });
        if (!run) {
            skipped.push({ id, reason: "Not found" });
            continue;
        }
        const feature = stopFeatureOf(run);
        if (!allowed.has(feature)) {
            allowed.set(feature, !!(await requireGemScannerAuthority({ cookie, set: {}, all: [feature] })));
        }
        if (!allowed.get(feature)) {
            skipped.push({ id, reason: "Missing authority" });
        } else if (!STOPPABLE_STATUSES.includes(run.status)) {
            skipped.push({ id, reason: "Already finished" });
        } else if (await stopGemTenderScanRunNow(run)) {
            stopped.push(id);
        } else {
            stopping.push(id);
        }
    }
    if (!stopped.length && !stopping.length && skipped.some((entry) => entry.reason === "Missing authority")) {
        set.status = 403;
        return scannerAuthError(set);
    }
    set.status = 200;
    return {
        message: `${stopped.length} stopped, ${stopping.length} stopping${skipped.length ? `, ${skipped.length} skipped` : ""}.`,
        stopped,
        stopping,
        skipped,
    };
}

/** Start a failed or stopped keyword scan again: the same run goes back to the queue. */
export async function retryGemTenderScanRun({ params, cookie, set }) {
    if (!(await requireGemScannerAuthority({ cookie, set, all: [GEM_SCANNER_FEATURES.START_SCAN] }))) {
        return scannerAuthError(set);
    }

    const run = await getGemTenderScanRunById({ id: params.id });
    if (!run) {
        set.status = 404;
        return { error: "Scan run not found" };
    }
    if (run.scan_type !== GEM_TENDER_SCAN_TYPES.DATE_RANGE) {
        set.status = 400;
        return { error: "Only a GeM scan can be retried" };
    }
    if (
        [GEM_TENDER_SCAN_STATUSES.QUEUED, GEM_TENDER_SCAN_STATUSES.RUNNING, GEM_TENDER_SCAN_STATUSES.STOPPING].includes(
            run.status,
        )
    ) {
        set.status = 409;
        return { error: "This scan is still active" };
    }

    const [savedItem] = await getGemTenderScanRunItemsByRunId({ run_id: run.id });
    if (!savedItem?.label) {
        set.status = 400;
        return { error: "This scan has no keyword to retry" };
    }
    // The same run starts over: its results are cleared and it waits for an agent again.
    await resetGemTenderScanRunById({ id: run.id });
    await resetGemTenderScanRunItemsByRunId({
        run_id: run.id,
        details: JSON.stringify({ categories: parseItemDetails(savedItem).categories || [] }),
    });
    await resetGemTenderScanAgentRunByRunId({ run_id: run.id });
    set.status = 202;
    return {
        message: `Scan #${run.id} scheduled again for “${savedItem.label}”. It starts when an agent picks it up.`,
        run: await getGemTenderScanRunById({ id: run.id }),
    };
}
