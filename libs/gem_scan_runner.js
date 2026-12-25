import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_SCAN_STATUSES } from "../constants.js";
import { getAllActiveGemSearchKeywordGroups } from "../db/gem_tender_category_search_keywords.js";
import { getAllGemTenderIds, getGemTendersMissingExtractedText } from "../db/gem_tenders.js";
import {
    getGemTenderScanRunById,
    getUnfinishedGemTenderScanRunIds,
    recoverStaleGemTenderScanRuns,
    updateGemTenderScanRunById,
} from "../db/gem_tender_scan_runs.js";
import { notifyGemScanFinished } from "./gem_scan_notify.js";
import {
    closeUnfinishedGemTenderScanRunItems,
    createGemTenderScanRunItem,
    updateGemTenderScanRunItemProgressById,
    finishGemTenderScanRunItem,
} from "../db/gem_tender_scan_run_items.js";
import { getIstDateTime } from "./date.js";
import { openHeadlessFirefox, quitDriver } from "./gem_browser.js";
import { cleanupCachedSourceMediaForClosedTenders } from "./gem_tender_source_files.js";
import {
    GEM_SCAN_ITEM_OUTCOMES,
    searchTendersByDateRange,
    searchTendersByKeyword,
    searchTendersByKeywordAndDates,
} from "./tenderer/gem_crawler.js";
import { GEM_SEARCH_MODES } from "./tenderer/gem_pom.js";
import { assignOpenGemTenderPriorities } from "./gem_tender_priority.js";

async function assignPrioritiesAfterScan() {
    try {
        const updated = await assignOpenGemTenderPriorities();
        logger.info(`gem tender priority assign updated ${updated} tender(s)`);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`gem tender priority assign failed: ${message}`);
    }
}

let queueTail = Promise.resolve();

// Runs the user asked to stop. The crawler polls this between pages / cards / tenders.
const stopRequests = new Set();

/** Ask a queued or running scan to stop. Safe to call more than once. */
export function requestGemScanStop(runId) {
    const id = Number(runId);
    if (id >= 1) stopRequests.add(id);
}

/** True once a stop was requested for the run (used by the AI analysis scan too). */
export function isGemScanStopRequested(runId) {
    return stopRequests.has(Number(runId));
}

/** Forget a stop request after the run has ended. */
export function clearGemScanStop(runId) {
    stopRequests.delete(Number(runId));
}

function normalizeKeywords(keywords) {
    return (keywords || [])
        .map((entry) => ({
            keyword: String(entry?.keyword || "").trim(),
            exact_search: !!entry?.exact_search,
            category_group_id:
                entry?.category_group_id != null && Number(entry.category_group_id) >= 1
                    ? Number(entry.category_group_id)
                    : null,
            tender_category_id:
                entry?.tender_category_id != null && Number(entry.tender_category_id) >= 1
                    ? Number(entry.tender_category_id)
                    : null,
            search_mode:
                entry?.search_mode === GEM_SEARCH_MODES.ALL_BIDS
                    ? GEM_SEARCH_MODES.ALL_BIDS
                    : GEM_SEARCH_MODES.ADVANCE_SEARCH,
            first_result_only: !!entry?.first_result_only,
        }))
        .filter((entry) => entry.keyword);
}

function initialItemType(entry) {
    if (/^GEM\/\d{4}\/[BR]\/\d+$/i.test(entry.keyword)) return "tender_number";
    return entry.search_mode === GEM_SEARCH_MODES.ALL_BIDS ? "keyword" : "category";
}

function failedResult(entry, message) {
    return {
        item_type: initialItemType(entry),
        outcome: GEM_SCAN_ITEM_OUTCOMES.FAILED,
        matched_category: null,
        total_records: 0,
        expected_pages: 0,
        pages_scanned: 0,
        ended_early: false,
        cards_found: 0,
        inserted: 0,
        skipped_existing: 0,
        skipped_ra: 0,
        failed: 0,
        error: message,
        in_scope: 0,
        out_of_scope: 0,
        tenders: { inserted: [], failed: [], existing: [], ra: [], in_scope: [], out_of_scope: [] },
    };
}

function runSummary(totals) {
    const parts = [
        `${totals.inserted} new`,
        `${totals.skippedExisting} already in DB`,
    ];
    if (totals.inScope) parts.push(`${totals.inScope} in scope`);
    if (totals.outOfScope) parts.push(`${totals.outOfScope} marked out of scope`);
    if (totals.vendorsAssigned) parts.push(`${totals.vendorsAssigned} vendor-tagged`);
    if (totals.skippedRa) parts.push(`${totals.skippedRa} RA skipped`);
    if (totals.failedTenders) parts.push(`${totals.failedTenders} tender(s) failed`);
    if (totals.failedItems) {
        parts.push(`${totals.failedItems} of ${totals.items} search(es) failed`);
    }
    return parts.join(", ");
}

function mergeCategoryCounts(into, from) {
    for (const [name, count] of Object.entries(from || {})) {
        into[name] = (into[name] || 0) + Number(count || 0);
    }
}

function scanItemDetailsPayload(result) {
    return {
        ...result.tenders,
        category_counts: result.category_counts || {},
        phrase_counts: result.phrase_counts || {},
        vendors_assigned: result.vendors_assigned || 0,
        skipped_count: result.skipped_other || 0,
        // One row per bid with its results page (History shows them as a table per page).
        rows: result.rows || [],
        // Categories whose search keyword was searched (History tabs, also when nothing was found).
        categories: result.categories || [],
        // Live view only: what the scan is doing right now.
        current: result.current || null,
    };
}

/**
 * Saves the running search's counts so History can show the scan live.
 * Writes are coalesced: at most one in flight, and the newest state wins.
 */
function createProgressWriter(itemId) {
    let busy = false;
    let pending = null;
    const write = async (result) => {
        busy = true;
        try {
            await updateGemTenderScanRunItemProgressById({
                id: itemId,
                total_records: result.total_records || 0,
                expected_pages: result.expected_pages || 0,
                pages_scanned: result.pages_scanned || 0,
                cards_found: result.cards_found || 0,
                inserted_count: result.inserted || 0,
                skipped_existing_count: result.skipped_existing || 0,
                skipped_ra_count: result.skipped_ra || 0,
                failed_count: result.failed || 0,
                in_scope_count: result.in_scope || 0,
                out_of_scope_count: result.out_of_scope || 0,
                details: JSON.stringify(scanItemDetailsPayload(result)),
            });
        } finally {
            busy = false;
            if (pending) {
                const next = pending;
                pending = null;
                write(next);
            }
        }
    };
    return (result) => {
        if (busy) {
            pending = result;
            return;
        }
        write(result);
    };
}

async function runGemScan({ runId, keywords, createdBy = null, onInserted = null }) {
    const keywordList = normalizeKeywords(keywords);
    if (!keywordList.length) {
        throw new Error("No keywords to scan");
    }
    const trackRun = runId >= 1;
    const stopRequested = () => trackRun && stopRequests.has(runId);

    // Stopped while still waiting in the queue: nothing to scan, just close the run.
    if (stopRequested()) {
        await updateGemTenderScanRunById({
            id: runId,
            status: GEM_TENDER_SCAN_STATUSES.STOPPED,
            tender_count: 0,
            error_message: "Stopped before it started",
            finished_on: getIstDateTime(),
        });
        stopRequests.delete(runId);
        await notifyGemScanFinished({ runId });
        return;
    }

    // The user the scan runs as (tender activity and assignment).
    let scanUserId = Number(createdBy) >= 1 ? Number(createdBy) : null;
    if (!scanUserId && trackRun) {
        const run = await getGemTenderScanRunById({ id: runId });
        scanUserId = Number(run?.created_by) >= 1 ? Number(run.created_by) : null;
    }

    if (trackRun) {
        await updateGemTenderScanRunById({
            id: runId,
            status: GEM_TENDER_SCAN_STATUSES.RUNNING,
        });
    }

    let driver = null;
    const totals = {
        items: keywordList.length,
        inserted: 0,
        skippedExisting: 0,
        skippedRa: 0,
        failedTenders: 0,
        inScope: 0,
        outOfScope: 0,
        vendorsAssigned: 0,
        categoryCounts: {},
        failedItems: 0,
    };
    let stopped = false;
    let searchesDone = 0;
    const insertedTenderIds = [];
    // While a stop is pending the run shows "stopping" instead of "running".
    const liveStatus = () =>
        stopRequested() ? GEM_TENDER_SCAN_STATUSES.STOPPING : GEM_TENDER_SCAN_STATUSES.RUNNING;

    try {
        await cleanupCachedSourceMediaForClosedTenders();

        driver = await openHeadlessFirefox({ label: "gem-scan" });

        for (let position = 0; position < keywordList.length; position++) {
            if (stopRequested()) {
                stopped = true;
                break;
            }
            const entry = keywordList[position];
            const itemId = trackRun
                ? await createGemTenderScanRunItem({
                      run_id: runId,
                      position,
                      item_type: initialItemType(entry),
                      label: entry.keyword,
                      search_mode: entry.search_mode,
                      started_on: getIstDateTime(),
                  })
                : null;

            let result;
            try {
                result = await searchTendersByKeyword(driver, {
                    ...entry,
                    scanUserId,
                    shouldStop: stopRequested,
                    onProgress: itemId ? createProgressWriter(itemId) : null,
                });
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                logger.error(`gem scan item "${entry.keyword}" failed: ${message}`);
                result = failedResult(entry, message);
            }

            totals.inserted += result.inserted;
            totals.skippedExisting += result.skipped_existing;
            totals.skippedRa += result.skipped_ra;
            totals.failedTenders += result.failed;
            totals.inScope += result.in_scope || 0;
            totals.outOfScope += result.out_of_scope || 0;
            totals.vendorsAssigned += result.vendors_assigned || 0;
            mergeCategoryCounts(totals.categoryCounts, result.category_counts);
            for (const entry of result.tenders?.inserted || []) {
                if (entry?.tender_id) insertedTenderIds.push(String(entry.tender_id));
            }
            searchesDone += 1;
            if (result.stopped) stopped = true;
            if (result.outcome === GEM_SCAN_ITEM_OUTCOMES.FAILED) {
                totals.failedItems += 1;
            }

            if (itemId) {
                await finishGemTenderScanRunItem({
                    id: itemId,
                    item_type: result.item_type,
                    matched_category_text: result.matched_category,
                    outcome: result.outcome,
                    total_records: result.total_records,
                    expected_pages: result.expected_pages,
                    pages_scanned: result.pages_scanned,
                    ended_early: result.ended_early,
                    cards_found: result.cards_found,
                    inserted_count: result.inserted,
                    skipped_existing_count: result.skipped_existing,
                    skipped_ra_count: result.skipped_ra,
                    failed_count: result.failed,
                    in_scope_count: result.in_scope || 0,
                    out_of_scope_count: result.out_of_scope || 0,
                    error_message: result.error,
                    details: JSON.stringify(scanItemDetailsPayload(result)),
                    finished_on: getIstDateTime(),
                });
            }

            if (trackRun) {
                await updateGemTenderScanRunById({
                    id: runId,
                    status: liveStatus(),
                    tender_count: totals.inserted,
                    error_message: runSummary(totals),
                });
            }
            if (stopped) break;
        }

        let status = GEM_TENDER_SCAN_STATUSES.COMPLETED;
        let summary = runSummary(totals);
        if (stopped) {
            status = GEM_TENDER_SCAN_STATUSES.STOPPED;
            const notStarted = totals.items - searchesDone;
            summary =
                `Stopped by user — ${summary}` +
                (notStarted > 0 ? `, ${notStarted} search(es) not started` : "");
        } else if (totals.failedItems === totals.items) {
            status = GEM_TENDER_SCAN_STATUSES.FAILED;
        } else if (totals.failedItems > 0 || totals.failedTenders > 0) {
            status = GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS;
        }

        if (trackRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status,
                tender_count: totals.inserted,
                error_message: summary,
                finished_on: getIstDateTime(),
            });
        }

        logger.info(
            `gem scan ${runId || "adhoc"} ${status} — ${summary} from ${keywordList.length} search(es)`,
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`gem scan ${runId || "adhoc"} failed: ${message}`);
        if (trackRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status: GEM_TENDER_SCAN_STATUSES.FAILED,
                tender_count: totals.inserted,
                error_message: `${message} (${runSummary(totals)})`,
                finished_on: getIstDateTime(),
            });
        }
    } finally {
        await quitDriver(driver, "gem-scan");
        if (trackRun) {
            stopRequests.delete(runId);
            // A search whose result could not be saved must not stay "running" forever.
            await closeUnfinishedGemTenderScanRunItems({
                run_id: runId,
                finished_on: getIstDateTime(),
            });
        }
    }

    // Always tell whoever started the scan how it went (completed, errors, failed or stopped).
    if (trackRun) await notifyGemScanFinished({ runId });
    // Optional follow-up on the tenders this scan added (e.g. AI analysis); never fails the scan.
    if (onInserted && insertedTenderIds.length) {
        try {
            await onInserted(insertedTenderIds);
        } catch (error) {
            logger.error(`gem scan ${runId || "adhoc"} onInserted failed: ${error}`);
        }
    }
    await assignPrioritiesAfterScan();
}

async function runGemDateRangeScan({ runId, dateRange, createdBy = null }) {
    const start = String(dateRange?.start || "").trim();
    const end = String(dateRange?.end || "").trim();
    const label = `dates ${start} → ${end}`;
    const trackRun = runId >= 1;
    const stopRequested = () => trackRun && stopRequests.has(runId);

    if (!start || !end) {
        throw new Error("Date-range scan needs start and end");
    }

    if (stopRequested()) {
        await updateGemTenderScanRunById({
            id: runId,
            status: GEM_TENDER_SCAN_STATUSES.STOPPED,
            tender_count: 0,
            error_message: "Stopped before it started",
            finished_on: getIstDateTime(),
        });
        stopRequests.delete(runId);
        await notifyGemScanFinished({ runId });
        return;
    }

    let scanUserId = Number(createdBy) >= 1 ? Number(createdBy) : null;
    if (!scanUserId && trackRun) {
        const run = await getGemTenderScanRunById({ id: runId });
        scanUserId = Number(run?.created_by) >= 1 ? Number(run.created_by) : null;
    }


    if (trackRun) {
        await updateGemTenderScanRunById({
            id: runId,
            status: GEM_TENDER_SCAN_STATUSES.RUNNING,
        });
    }

    let driver = null;
    const totals = {
        items: 1,
        inserted: 0,
        skippedExisting: 0,
        skippedRa: 0,
        failedTenders: 0,
        inScope: 0,
        outOfScope: 0,
        vendorsAssigned: 0,
        categoryCounts: {},
        failedItems: 0,
    };

    try {
        await cleanupCachedSourceMediaForClosedTenders();
        driver = await openHeadlessFirefox({ label: "gem-scan" });

        const itemId = trackRun
            ? await createGemTenderScanRunItem({
                  run_id: runId,
                  position: 0,
                  item_type: "date_range",
                  label,
                  search_mode: GEM_SEARCH_MODES.ADVANCE_SEARCH,
                  started_on: getIstDateTime(),
              })
            : null;

        let result;
        try {
            result = await searchTendersByDateRange(driver, {
                start,
                end,
                scanUserId,
                shouldStop: stopRequested,
                onProgress: itemId ? createProgressWriter(itemId) : null,
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error(`gem date-range scan failed: ${message}`);
            result = failedResult(
                { keyword: label, search_mode: GEM_SEARCH_MODES.ADVANCE_SEARCH },
                message,
            );
            result.item_type = "date_range";
        }

        totals.inserted += result.inserted;
        totals.skippedExisting += result.skipped_existing;
        totals.skippedRa += result.skipped_ra;
        totals.failedTenders += result.failed;
        totals.inScope += result.in_scope || 0;
        totals.outOfScope += result.out_of_scope || 0;
        totals.vendorsAssigned += result.vendors_assigned || 0;
        mergeCategoryCounts(totals.categoryCounts, result.category_counts);
        if (result.outcome === GEM_SCAN_ITEM_OUTCOMES.FAILED) {
            totals.failedItems += 1;
        }

        if (itemId) {
            await finishGemTenderScanRunItem({
                id: itemId,
                item_type: "date_range",
                matched_category_text: null,
                outcome: result.outcome,
                total_records: result.total_records,
                expected_pages: result.expected_pages,
                pages_scanned: result.pages_scanned,
                ended_early: result.ended_early,
                cards_found: result.cards_found,
                inserted_count: result.inserted,
                skipped_existing_count: result.skipped_existing,
                skipped_ra_count: result.skipped_ra,
                failed_count: result.failed,
                in_scope_count: result.in_scope || 0,
                out_of_scope_count: result.out_of_scope || 0,
                error_message: result.error,
                details: JSON.stringify(scanItemDetailsPayload(result)),
                finished_on: getIstDateTime(),
            });
        }

        let status = GEM_TENDER_SCAN_STATUSES.COMPLETED;
        let summary = runSummary(totals);
        if (result.stopped || stopRequested()) {
            status = GEM_TENDER_SCAN_STATUSES.STOPPED;
            summary = `Stopped by user — ${summary}`;
        } else if (totals.failedItems === totals.items) {
            status = GEM_TENDER_SCAN_STATUSES.FAILED;
        } else if (totals.failedItems > 0 || totals.failedTenders > 0) {
            status = GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS;
        }

        if (trackRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status,
                tender_count: totals.inserted,
                error_message: summary,
                finished_on: getIstDateTime(),
            });
        }
        logger.info(`gem scan ${runId} ${status} — ${summary} (date range)`);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`gem date-range scan ${runId} failed: ${message}`);
        if (trackRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status: GEM_TENDER_SCAN_STATUSES.FAILED,
                tender_count: totals.inserted,
                error_message: `${message} (${runSummary(totals)})`,
                finished_on: getIstDateTime(),
            });
        }
    } finally {
        await quitDriver(driver, "gem-scan");
        if (trackRun) {
            stopRequests.delete(runId);
            await closeUnfinishedGemTenderScanRunItems({
                run_id: runId,
                finished_on: getIstDateTime(),
            });
        }
    }

    if (trackRun) await notifyGemScanFinished({ runId });
    await assignPrioritiesAfterScan();
}

/**
 * The GeM scan: for every ACTIVE category, every search keyword is searched on /all-bids for the Bid End
 * Date range and the new tenders are added. A keyword shared by several categories is searched once and the
 * tenders found get all those categories. Each new tender goes straight to the AI scope check (aiSink),
 * which runs in the background as the scan user while the scraping carries on.
 */
async function runGemKeywordDateScan({ runId, dateRange, createdBy = null, createAiSink = null }) {
    const start = String(dateRange?.start || "").trim();
    const end = String(dateRange?.end || "").trim();
    const trackRun = runId >= 1;
    let stopSeen = false;
    const stopRequested = () => stopSeen || (trackRun && stopRequests.has(runId));

    if (!start || !end) {
        throw new Error("The scan needs start and end dates");
    }

    const finishRun = async (fields) => {
        if (!trackRun) return;
        await updateGemTenderScanRunById({ id: runId, finished_on: getIstDateTime(), ...fields });
        stopRequests.delete(runId);
        await notifyGemScanFinished({ runId });
    };

    if (stopRequested()) {
        await finishRun({
            status: GEM_TENDER_SCAN_STATUSES.STOPPED,
            tender_count: 0,
            error_message: "Stopped before it started",
        });
        return;
    }

    let scanUserId = Number(createdBy) >= 1 ? Number(createdBy) : null;
    if (!scanUserId && trackRun) {
        const run = await getGemTenderScanRunById({ id: runId });
        scanUserId = Number(run?.created_by) >= 1 ? Number(run.created_by) : null;
    }

    const groups = await getAllActiveGemSearchKeywordGroups();
    if (groups === null || !groups.length) {
        await finishRun({
            status: GEM_TENDER_SCAN_STATUSES.FAILED,
            tender_count: 0,
            error_message:
                groups === null
                    ? "Could not load the category search keywords, nothing was scanned"
                    : "No active category has a search keyword, nothing was scanned",
        });
        return;
    }

    if (trackRun) {
        await updateGemTenderScanRunById({
            id: runId,
            status: GEM_TENDER_SCAN_STATUSES.RUNNING,
            keyword_count: groups.length,
        });
    }

    let driver = null;
    let aiSink = null;
    const totals = {
        items: groups.length,
        inserted: 0,
        skippedExisting: 0,
        skippedRa: 0,
        failedTenders: 0,
        inScope: 0,
        outOfScope: 0,
        vendorsAssigned: 0,
        categoryCounts: {},
        failedItems: 0,
    };
    let stopped = false;

    try {
        await cleanupCachedSourceMediaForClosedTenders();
        if (createAiSink && scanUserId) {
            try {
                aiSink = await createAiSink({
                    scanRunId: runId,
                    userId: scanUserId,
                    shouldStop: stopRequested,
                });
            } catch (error) {
                logger.error(`gem scan ${runId}: AI scope check unavailable: ${error}`);
            }
        }

        // Shared by every search of this scan, so a tender found by two keywords is added once.
        const knownTenderIds = await getAllGemTenderIds();
        const missingTextByTenderId = new Map();
        for (const row of await getGemTendersMissingExtractedText()) {
            const key = String(row?.tender_id || "").trim();
            if (key) missingTextByTenderId.set(key, row);
        }
        driver = await openHeadlessFirefox({ label: "gem-scan" });

        for (let position = 0; position < groups.length; position++) {
            if (stopRequested()) {
                stopped = true;
                break;
            }
            const group = groups[position];
            const itemId = trackRun
                ? await createGemTenderScanRunItem({
                      run_id: runId,
                      position,
                      item_type: "keyword",
                      label: group.keyword,
                      search_mode: GEM_SEARCH_MODES.ALL_BIDS,
                      started_on: getIstDateTime(),
                  })
                : null;

            let result;
            try {
                result = await searchTendersByKeywordAndDates(driver, {
                    keyword: group.keyword,
                    categories: group.categories,
                    start,
                    end,
                    knownTenderIds,
                    missingTextByTenderId,
                    scanUserId,
                    shouldStop: stopRequested,
                    onProgress: itemId ? createProgressWriter(itemId) : null,
                    onNewTender: aiSink
                        ? ({ tenderRowId, tenderId }) => aiSink.enqueue({ tenderRowId, tenderId })
                        : null,
                });
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                logger.error(`gem scan item "${group.keyword}" failed: ${message}`);
                result = failedResult({ keyword: group.keyword, search_mode: GEM_SEARCH_MODES.ALL_BIDS }, message);
                result.item_type = "keyword";
            }

            totals.inserted += result.inserted;
            totals.skippedExisting += result.skipped_existing;
            totals.skippedRa += result.skipped_ra;
            totals.failedTenders += result.failed;
            mergeCategoryCounts(totals.categoryCounts, result.category_counts);
            if (result.outcome === GEM_SCAN_ITEM_OUTCOMES.FAILED) totals.failedItems += 1;

            if (itemId) {
                await finishGemTenderScanRunItem({
                    id: itemId,
                    item_type: "keyword",
                    matched_category_text: group.categories.map((category) => category.name).join(", ") || null,
                    outcome: result.outcome,
                    total_records: result.total_records,
                    expected_pages: result.expected_pages,
                    pages_scanned: result.pages_scanned,
                    ended_early: result.ended_early,
                    cards_found: result.cards_found,
                    inserted_count: result.inserted,
                    skipped_existing_count: result.skipped_existing,
                    skipped_ra_count: result.skipped_ra,
                    failed_count: result.failed,
                    in_scope_count: 0,
                    out_of_scope_count: 0,
                    error_message: result.error,
                    details: JSON.stringify(scanItemDetailsPayload(result)),
                    finished_on: getIstDateTime(),
                });
            }
            if (trackRun) {
                await updateGemTenderScanRunById({
                    id: runId,
                    status: stopRequested()
                        ? GEM_TENDER_SCAN_STATUSES.STOPPING
                        : GEM_TENDER_SCAN_STATUSES.RUNNING,
                    tender_count: totals.inserted,
                });
            }
            if (result.stopped) {
                stopped = true;
                stopSeen = true;
                break;
            }
            // A short breather between searches: GeM answers many quick searches with connection resets.
            await new Promise((resolve) => setTimeout(resolve, 2000));
        }

        let status = GEM_TENDER_SCAN_STATUSES.COMPLETED;
        let summary = runSummary(totals);
        if (stopped || stopRequested()) {
            stopSeen = true;
            status = GEM_TENDER_SCAN_STATUSES.STOPPED;
            summary = `Stopped by user — ${summary}`;
        } else if (totals.failedItems === totals.items) {
            status = GEM_TENDER_SCAN_STATUSES.FAILED;
        } else if (totals.failedItems > 0 || totals.failedTenders > 0) {
            status = GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS;
        }
        if (trackRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status,
                tender_count: totals.inserted,
                error_message: summary,
                finished_on: getIstDateTime(),
            });
        }
        logger.info(`gem scan ${runId} ${status} — ${summary} (${groups.length} search keyword(s))`);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`gem scan ${runId} failed: ${message}`);
        if (trackRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status: GEM_TENDER_SCAN_STATUSES.FAILED,
                tender_count: totals.inserted,
                error_message: `${message} (${runSummary(totals)})`,
                finished_on: getIstDateTime(),
            });
        }
    } finally {
        await quitDriver(driver, "gem-scan");
        if (trackRun) {
            await closeUnfinishedGemTenderScanRunItems({ run_id: runId, finished_on: getIstDateTime() });
        }
    }

    if (trackRun) await notifyGemScanFinished({ runId });
    // The scan itself is finished; the AI scope check may still be working through the last tenders.
    if (aiSink) {
        try {
            await aiSink.finish();
        } catch (error) {
            logger.error(`gem scan ${runId}: AI scope check finish failed: ${error}`);
        }
    }
    if (trackRun) stopRequests.delete(runId);
    await assignPrioritiesAfterScan();
}

/**
 * Queue a GeM scan on a single in-process chain (one browser at a time).
 * Pass `dateRange: { start, end }` for the category keyword scan (manual / automatic), or `keywords` for adhoc lines.
 * createAiSink: factory of the instant AI scope check (see services/gem_scan_ai_sink.js).
 */
export function enqueueGemScanJob({
    runId,
    keywords = null,
    dateRange = null,
    createdBy = null,
    onInserted = null,
    createAiSink = null,
}) {
    const id = Number(runId) >= 1 ? Number(runId) : Date.now();
    queueTail = queueTail
        .then(() => {
            if (dateRange?.start && dateRange?.end) {
                return runGemKeywordDateScan({
                    runId: Number(runId),
                    dateRange,
                    createdBy,
                    createAiSink,
                });
            }
            return runGemScan({ runId: Number(runId), keywords, createdBy, onInserted });
        })
        .catch((error) => {
            const message = error instanceof Error ? error.message : String(error);
            logger.error(`gem scan queue error: ${message}`);
        });
    return { id };
}

export async function initGemScanRunner() {
    const interruptedRunIds = await getUnfinishedGemTenderScanRunIds();
    await recoverStaleGemTenderScanRuns({
        finished_on: getIstDateTime(),
    });
    await closeUnfinishedGemTenderScanRunItems({ finished_on: getIstDateTime() });
    // A restart kills any scan in flight; those starters get a "failed" summary too.
    for (const runId of interruptedRunIds) {
        await notifyGemScanFinished({ runId });
    }
    logger.info("GeM scan runner ready");
    // Score after boot so a large extracted_text pass cannot block the HTTP server.
    assignPrioritiesAfterScan();
}
