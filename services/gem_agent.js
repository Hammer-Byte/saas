import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_SCAN_STATUSES } from "../constants.js";
import { createGemTenderAiBatch, createGemTenderAiBatchItem, getGemTenderAiBatchByRunId } from "../db/gem_tender_ai_batches.js";
import {
    getAllStaleGemTenderScanAgentRuns,
    getAllWaitingGemTenderScanAgentRuns,
    getGemTenderScanAgentRunByRunId,
    updateGemTenderScanAgentRunClaimByRunId,
    updateGemTenderScanAgentRunProgressByRunId,
    updateGemTenderScanAgentRunReleaseByRunId,
    updateGemTenderScanAgentRunTakeOverByRunId,
} from "../db/gem_tender_scan_agent_runs.js";
import {
    finishGemTenderScanRunItem,
    getGemTenderScanRunItemsByRunId,
    startGemTenderScanRunItemById,
    updateGemTenderScanRunItemProgressById,
    updateGemTenderScanRunItemTotalRecordsById,
} from "../db/gem_tender_scan_run_items.js";
import {
    claimNextQueuedGemTenderScanRun,
    getGemTenderScanRunById,
    updateGemTenderScanRunById,
} from "../db/gem_tender_scan_runs.js";
import { AI_MODULES, resolveAiModule } from "../libs/ai_platforms.js";
import { getIstDateTime } from "../libs/date.js";
import { assignOpenGemTenderPriorities } from "../libs/gem_tender_priority.js";
import { cleanupCachedSourceMediaForClosedTenders } from "../libs/gem_tender_source_files.js";
import { notifyGemScanFinished } from "../libs/gem_scan_notify.js";
import { GEM_SCANNER_FEATURES, requireGemScannerAuthority, scannerAuthError } from "./gem_scanner_access.js";

/** An agent that has not reported for this long is considered gone. */
const AGENT_SILENCE_MINUTES = 5;
const ROWS_LIMIT = 2000;
/** Shown on a running scan whose agent is gone (the History page looks for this text). */
const WAITING_NOTE = "Waiting for an agent — the last agent stopped reporting";
const silenceLimit = () => getIstDateTime(new Date(Date.now() - AGENT_SILENCE_MINUTES * 60000));
const ACTIVE_STATUSES = [GEM_TENDER_SCAN_STATUSES.RUNNING, GEM_TENDER_SCAN_STATUSES.STOPPING];

const ROW_KIND_COUNTERS = {
    inserted: "inserted_count",
    existing: "skipped_existing_count",
    ra: "skipped_ra_count",
    failed: "failed_count",
};

function parseItemDetails(item) {
    try {
        return JSON.parse(item?.details || "{}") || {};
    } catch {
        return {};
    }
}

const requireAgentUser = ({ cookie, set }) =>
    requireGemScannerAuthority({ cookie, set, all: [GEM_SCANNER_FEATURES.START_SCAN] });

/**
 * The run an agent reports on: it must be active and claimed by that agent's user.
 * Returns { run, agentRun, item } or { status } (404 / 403) when the agent may not use it.
 */
export async function getGemAgentRun({ id, currentUser }) {
    const run = await getGemTenderScanRunById({ id });
    const agentRun = run ? await getGemTenderScanAgentRunByRunId({ run_id: run.id }) : null;
    if (!run || !agentRun) return { status: 404 };
    if (!ACTIVE_STATUSES.includes(run.status) || Number(agentRun.agent_user_id) !== Number(currentUser.id)) {
        return { status: 403 };
    }
    const [item] = await getGemTenderScanRunItemsByRunId({ run_id: run.id });
    return { run, agentRun, item };
}

async function resolveAgentRun({ id, currentUser, set }) {
    const found = await getGemAgentRun({ id, currentUser });
    if (found.status) {
        set.status = found.status;
        return null;
    }
    return found;
}

/**
 * Adds one bid to the run's search row: a History table row, the counters and the run's "new tenders" count.
 * kind: inserted | existing | failed | ra | skipped (the agent itself sends ra, skipped, failed, and existing for a tender it already sent unchanged).
 */
export async function recordGemAgentRunTender({ run_id, page = 0, tender_id = null, kind, note = null }) {
    const [item] = await getGemTenderScanRunItemsByRunId({ run_id });
    if (!item || item.status !== "running") return;
    const details = parseItemDetails(item);
    const rows = Array.isArray(details.rows) ? details.rows : [];
    // A scan carried on by another agent walks the list again: a tender it skips as already sent keeps its first row.
    if (kind === "existing" && tender_id && rows.some((row) => row.tender_id === tender_id && row.kind !== "failed")) return;
    if (rows.length < ROWS_LIMIT) rows.push({ page, tender_id, kind, note });
    details.rows = rows;
    if (kind === "failed") details.failed = [...(details.failed || []), { tender_id, error: note }].slice(0, 200);
    if (kind === "skipped") details.skipped_count = Number(details.skipped_count || 0) + 1;

    const counters = {
        inserted_count: Number(item.inserted_count || 0),
        skipped_existing_count: Number(item.skipped_existing_count || 0),
        skipped_ra_count: Number(item.skipped_ra_count || 0),
        failed_count: Number(item.failed_count || 0),
    };
    if (ROW_KIND_COUNTERS[kind]) counters[ROW_KIND_COUNTERS[kind]] += 1;
    await updateGemTenderScanRunItemProgressById({
        id: item.id,
        total_records: Number(item.total_records || 0),
        expected_pages: Number(item.expected_pages || 0),
        pages_scanned: Math.max(Number(item.pages_scanned || 0), Number(page) || 0),
        cards_found: Number(item.cards_found || 0) + 1,
        ...counters,
        details: JSON.stringify(details),
    });
    if (kind === "inserted") await updateGemTenderScanRunById({ id: run_id, tender_count: counters.inserted_count });
}

/** The AI scope-check result of a tender, shown on its History row (kept in the run's AI batch). */
export async function recordGemAgentRunAi({ run_id, gem_tender_row_id, tender_id, ai }) {
    if (!(await getGemTenderAiBatchByRunId({ run_id }))) {
        const resolved = await resolveAiModule(AI_MODULES.GEM_TENDER_ANALYSIS);
        await createGemTenderAiBatch({
            run_id,
            model: resolved ? `${resolved.platform.slug}/${resolved.model}` : "",
            settings_json: JSON.stringify({ source: "gem_agent" }),
        });
    }
    const agentRun = await getGemTenderScanAgentRunByRunId({ run_id });
    const item = { run_id, position: Number(agentRun?.processed || 0) + 1, gem_tender_row_id, tender_id };
    if (ai.status) {
        await createGemTenderAiBatchItem({
            ...item,
            outcome: "analyzed",
            status: ai.status,
            description: [ai.description, ai.note].filter(Boolean).join("\n"),
            action: ai.action,
            action_applied: ai.applied,
        });
    } else {
        await createGemTenderAiBatchItem({
            ...item,
            outcome: ai.error ? "failed" : "skipped",
            error_message: ai.error || `Not analysed: ${ai.skipped}`,
        });
    }
}

/** A scan whose agent went quiet is carried on by the agent that asks next (before any queued scan). */
async function takeOverWaitingGemAgentRun({ currentUser }) {
    const before = silenceLimit();
    for (const waiting of await getAllWaitingGemTenderScanAgentRuns({ before })) {
        if (await updateGemTenderScanAgentRunTakeOverByRunId({ run_id: waiting.run_id, agent_user_id: currentUser.id, before })) {
            await updateGemTenderScanRunById({ id: waiting.run_id, error_message: null });
            return waiting.run_id;
        }
    }
    return null;
}

/** POST /gem-agent/claim: the agent carries on with a scan that lost its agent, else takes the oldest queued scan. */
export async function claimGemAgentRun({ cookie, set }) {
    const currentUser = await requireAgentUser({ cookie, set });
    if (!currentUser) return scannerAuthError(set);

    let runId = await takeOverWaitingGemAgentRun({ currentUser });
    const tookOver = !!runId;
    if (!runId) runId = await claimNextQueuedGemTenderScanRun();
    if (!runId) return { run: null };
    const run = await getGemTenderScanRunById({ id: runId });
    const [item] = await getGemTenderScanRunItemsByRunId({ run_id: runId });
    const agentRun = await getGemTenderScanAgentRunByRunId({ run_id: runId });
    if (!tookOver) {
        await updateGemTenderScanAgentRunClaimByRunId({ run_id: runId, agent_user_id: currentUser.id });
        if (item) await startGemTenderScanRunItemById({ id: item.id, started_on: getIstDateTime() });
    }
    logger.info(`gem agent: ${currentUser.email} ${tookOver ? "carries on with" : "took"} scan #${runId} “${item?.label}”`);
    return {
        run: {
            id: runId,
            keyword: item?.label || "",
            start: run.date_start ? String(run.date_start).slice(0, 10) : null,
            end: run.date_end ? String(run.date_end).slice(0, 10) : null,
            category_ids: String(agentRun?.category_ids || "")
                .split(",")
                .map(Number)
                .filter((id) => id >= 1),
        },
    };
}

/** POST /gem-agent/runs/:id/progress: heartbeat + counts; tells the agent when the user pressed Stop. */
export async function updateGemAgentRunProgress({ params, body, cookie, set }) {
    const currentUser = await requireAgentUser({ cookie, set });
    if (!currentUser) return scannerAuthError(set);
    const resolved = await resolveAgentRun({ id: params.id, currentUser, set });
    if (!resolved) return { error: set.status === 404 ? "Scan run not found" : "This scan is not running for you" };
    const { run, item } = resolved;

    if (body.row) await recordGemAgentRunTender({ run_id: run.id, ...body.row });
    await updateGemTenderScanAgentRunProgressByRunId({ run_id: run.id, total: body.total, processed: body.processed });
    if (item && Number(item.total_records) !== body.total) {
        await updateGemTenderScanRunItemTotalRecordsById({ id: item.id, total_records: body.total });
    }
    return { stop: run.status === GEM_TENDER_SCAN_STATUSES.STOPPING };
}

function summaryOf({ item, agentRun }) {
    const parts = [
        `Processed ${agentRun.processed} of ${agentRun.total}`,
        `${item.inserted_count} new`,
        `${item.skipped_existing_count} already in DB`,
    ];
    if (Number(item.skipped_ra_count)) parts.push(`${item.skipped_ra_count} RA skipped`);
    if (Number(item.failed_count)) parts.push(`${item.failed_count} failed`);
    return parts.join(" · ");
}

/** Ends an active run with the given status and the usual follow-up (item, email, priorities, media cleanup). */
async function closeGemAgentRun({ run, status, message }) {
    const [item] = await getGemTenderScanRunItemsByRunId({ run_id: run.id });
    const agentRun = await getGemTenderScanAgentRunByRunId({ run_id: run.id });
    const finishedOn = getIstDateTime();
    const summary = item && agentRun ? summaryOf({ item, agentRun }) : "";
    if (item) {
        const failed = status === GEM_TENDER_SCAN_STATUSES.FAILED;
        await finishGemTenderScanRunItem({
            id: item.id,
            item_type: item.item_type,
            matched_category_text: item.matched_category_text,
            outcome: failed ? "failed" : status === GEM_TENDER_SCAN_STATUSES.STOPPED ? "stopped" : Number(item.inserted_count) ? "inserted" : Number(item.total_records) ? "skipped_only" : "no_results",
            total_records: Number(agentRun?.total || item.total_records || 0),
            expected_pages: Number(item.expected_pages || 0),
            pages_scanned: Number(item.pages_scanned || 0),
            cards_found: Number(item.cards_found || 0),
            inserted_count: Number(item.inserted_count || 0),
            skipped_existing_count: Number(item.skipped_existing_count || 0),
            skipped_ra_count: Number(item.skipped_ra_count || 0),
            failed_count: Number(item.failed_count || 0),
            error_message: failed ? message : null,
            details: item.details,
            finished_on: finishedOn,
        });
    }
    await updateGemTenderScanRunById({
        id: run.id,
        status,
        tender_count: Number(item?.inserted_count || 0),
        error_message: [message, summary].filter(Boolean).join(" — "),
        finished_on: finishedOn,
    });
    logger.info(`gem scan ${run.id} ${status} — ${message || summary}`);
    await notifyGemScanFinished({ runId: run.id });
    await assignOpenGemTenderPriorities().catch((error) => logger.error(`gem tender priority assign: ${error}`));
    await cleanupCachedSourceMediaForClosedTenders().catch((error) => logger.error(`gem media cleanup: ${error}`));
}

/** POST /gem-agent/runs/:id/finish: the server decides the end state from what the agent reported. */
export async function finishGemAgentRun({ params, body, cookie, set }) {
    const currentUser = await requireAgentUser({ cookie, set });
    if (!currentUser) return scannerAuthError(set);
    const resolved = await resolveAgentRun({ id: params.id, currentUser, set });
    if (!resolved) return { error: set.status === 404 ? "Scan run not found" : "This scan is not running for you" };
    const { run, agentRun, item } = resolved;

    // The agent was closed: the scan keeps running and waits for an agent to carry on (unless the user had pressed Stop).
    if (body.released && !body.error && !body.stopped && run.status !== GEM_TENDER_SCAN_STATUSES.STOPPING) {
        await updateGemTenderScanAgentRunReleaseByRunId({ run_id: run.id });
        await updateGemTenderScanRunById({ id: run.id, error_message: WAITING_NOTE });
        return { status: run.status };
    }

    let status;
    let message = "";
    if (body.error) {
        status = GEM_TENDER_SCAN_STATUSES.FAILED;
        message = body.error;
    } else if (body.stopped || run.status === GEM_TENDER_SCAN_STATUSES.STOPPING) {
        status = GEM_TENDER_SCAN_STATUSES.STOPPED;
        message = "Stopped by user";
    } else if (Number(agentRun.processed) < Number(agentRun.total)) {
        status = GEM_TENDER_SCAN_STATUSES.FAILED;
        message = "The agent finished before every tender was processed";
    } else {
        status = Number(item?.failed_count) ? GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS : GEM_TENDER_SCAN_STATUSES.COMPLETED;
    }
    await closeGemAgentRun({ run, status, message });
    return { status };
}

/**
 * Runs whose agent went quiet: a running scan stays running and is marked as waiting for an agent (the next agent
 * carries on with it); a stopping one ends as stopped. Called by the watch timer.
 */
export async function markStaleGemAgentRuns() {
    for (const stale of await getAllStaleGemTenderScanAgentRuns({ before: silenceLimit() })) {
        const run = await getGemTenderScanRunById({ id: stale.run_id });
        if (!run) continue;
        if (run.status === GEM_TENDER_SCAN_STATUSES.STOPPING) {
            await closeGemAgentRun({ run, status: GEM_TENDER_SCAN_STATUSES.STOPPED, message: "Stopped by user" });
        } else if (run.status === GEM_TENDER_SCAN_STATUSES.RUNNING && run.error_message !== WAITING_NOTE) {
            await updateGemTenderScanRunById({ id: run.id, error_message: WAITING_NOTE });
            logger.info(`gem scan ${run.id}: ${WAITING_NOTE}`);
        }
    }
}
