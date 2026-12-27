import { GEM_TENDER_SCAN_STATUSES, GEM_TENDER_SCAN_TYPES } from "../constants.js";
import {
    getGemTenderAiBatchByRunId,
    getGemTenderAiBatchBySourceRunId,
    getGemTenderAiBatchItemsByRunId,
} from "../db/gem_tender_ai_batches.js";
import { getGemTenderRowIdsByTenderIds } from "../db/gem_tenders.js";
import { getGemTenderScanRunItemsByRunId } from "../db/gem_tender_scan_run_items.js";
import {
    getAllGemTenderScanRuns,
    getGemTenderScanRunById,
    updateGemTenderScanRunById,
} from "../db/gem_tender_scan_runs.js";
import { getIstDate, parseQueryDate } from "../libs/date.js";
import { getAllActiveGemSearchKeywordGroups } from "../db/gem_tender_category_search_keywords.js";
import { startGemKeywordScanJob } from "./gem_scanner.js";
import { resetGemTenderScanRunById } from "../db/gem_tender_scan_runs.js";
import { resetGemTenderScanRunItemsByRunId } from "../db/gem_tender_scan_run_items.js";
import { requestGemScanStop } from "../libs/gem_scan_runner.js";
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

/** Ask a queued or running scan to stop; what it already added is kept. */
export async function stopGemTenderScanRun({ params, cookie, set }) {
    const run = await getGemTenderScanRunById({ id: params.id });
    if (!run) {
        set.status = 404;
        return { error: "Scan run not found" };
    }

    // AI analysis runs are started from the AI analysis tab, GeM scans from the Scan button.
    const feature =
        run.scan_type === GEM_TENDER_SCAN_TYPES.AI_ANALYSIS
            ? GEM_SCANNER_FEATURES.AI_MODEL
            : GEM_SCANNER_FEATURES.START_SCAN;
    if (!(await requireGemScannerAuthority({ cookie, set, all: [feature] }))) {
        return scannerAuthError(set);
    }

    const active = [
        GEM_TENDER_SCAN_STATUSES.QUEUED,
        GEM_TENDER_SCAN_STATUSES.RUNNING,
        GEM_TENDER_SCAN_STATUSES.STOPPING,
    ];
    if (!active.includes(run.status)) {
        set.status = 409;
        return { error: "This scan has already finished" };
    }

    // Register the request first so the runner never overwrites "stopping" with "running".
    requestGemScanStop(run.id);
    if (run.status !== GEM_TENDER_SCAN_STATUSES.STOPPING) {
        await updateGemTenderScanRunById({
            id: run.id,
            status: GEM_TENDER_SCAN_STATUSES.STOPPING,
        });
    }

    set.status = 202;
    return {
        message: "Stopping the scan. Tenders already added are kept.",
        run: await getGemTenderScanRunById({ id: run.id }),
    };
}

/** Start a failed or stopped keyword scan again: the same run goes back to the queue. */
export async function retryGemTenderScanRun({ params, cookie, set }) {
    const currentUser = await requireGemScannerAuthority({ cookie, set, all: [GEM_SCANNER_FEATURES.START_SCAN] });
    if (!currentUser) return scannerAuthError(set);

    const run = await getGemTenderScanRunById({ id: params.id });
    if (!run) {
        set.status = 404;
        return { error: "Scan run not found" };
    }
    if (run.scan_type !== GEM_TENDER_SCAN_TYPES.DATE_RANGE || !run.date_start || !run.date_end) {
        set.status = 400;
        return { error: "Only a GeM keyword scan can be retried" };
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
    const groups = await getAllActiveGemSearchKeywordGroups({});
    const group = (groups || []).find(
        (candidate) => candidate.keyword.toLowerCase() === String(savedItem.label).trim().toLowerCase(),
    );
    if (!group) {
        set.status = 400;
        return { error: `“${savedItem.label}” is no longer an active category search keyword` };
    }
    // Same categories as the original scan when they are still linked to the keyword.
    const savedCategoryNames = parseItemDetails(savedItem).categories || [];
    const sameCategories = group.categories.filter((category) => savedCategoryNames.includes(category.name));
    const retryGroup = {
        keyword: group.keyword,
        categories: sameCategories.length ? sameCategories : group.categories,
    };
    // The same run starts over: its results are cleared and it goes back to the queue.
    await resetGemTenderScanRunById({ id: run.id });
    await resetGemTenderScanRunItemsByRunId({
        run_id: run.id,
        details: JSON.stringify({ categories: retryGroup.categories.map((category) => category.name) }),
    });
    startGemKeywordScanJob({
        runId: run.id,
        group: retryGroup,
        start: String(run.date_start).slice(0, 10),
        end: String(run.date_end).slice(0, 10),
        createdBy: Number(run.created_by) >= 1 ? Number(run.created_by) : currentUser.id,
    });
    set.status = 202;
    return {
        message: `Scan #${run.id} queued again for “${group.keyword}”`,
        run: await getGemTenderScanRunById({ id: run.id }),
    };
}
