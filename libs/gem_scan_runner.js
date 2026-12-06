import { logger } from "@hammerbyte/utils";
import { GEM_TENDER_SCAN_STATUSES } from "../constants.js";
import { getAllGemOutOfScopePhrases } from "../db/gem_out_of_scope_phrases.js";
import {
    getGemTenderScanRunById,
    recoverStaleGemTenderScanRuns,
    updateGemTenderScanRunById,
} from "../db/gem_tender_scan_runs.js";
import { prepareOutOfScopePhrases } from "./gem_out_of_scope.js";
import {
    createGemTenderScanRunItem,
    finishGemTenderScanRunItem,
} from "../db/gem_tender_scan_run_items.js";
import { toDbDateTime } from "./date.js";
import { openHeadlessFirefox, quitDriver } from "./gem_browser.js";
import { cleanupCachedSourceMediaForClosedTenders } from "./gem_tender_source_files.js";
import { GEM_SCAN_ITEM_OUTCOMES, searchTendersByKeyword } from "./tenderer/gem_crawler.js";
import { GEM_SEARCH_MODES } from "./tenderer/gem_pom.js";

let queueTail = Promise.resolve();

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
        out_of_scope: 0,
        tenders: { inserted: [], failed: [], existing: [], ra: [], out_of_scope: [] },
    };
}

function runSummary(totals) {
    const parts = [
        `${totals.inserted} new`,
        `${totals.skippedExisting} already in DB`,
    ];
    if (totals.outOfScope) parts.push(`${totals.outOfScope} marked out of scope`);
    if (totals.skippedRa) parts.push(`${totals.skippedRa} RA skipped`);
    if (totals.failedTenders) parts.push(`${totals.failedTenders} tender(s) failed`);
    if (totals.failedItems) {
        parts.push(`${totals.failedItems} of ${totals.items} search(es) failed`);
    }
    return parts.join(", ");
}

async function runGemScan({ runId, keywords, createdBy = null }) {
    const keywordList = normalizeKeywords(keywords);
    if (!keywordList.length) {
        throw new Error("No keywords to scan");
    }
    const trackRun = runId >= 1;

    // Out of scope phrases are loaded once per run; matches are attributed to whoever started it.
    let scanUserId = Number(createdBy) >= 1 ? Number(createdBy) : null;
    if (!scanUserId && trackRun) {
        const run = await getGemTenderScanRunById({ id: runId });
        scanUserId = Number(run?.created_by) >= 1 ? Number(run.created_by) : null;
    }
    const outOfScopePhrases = scanUserId
        ? prepareOutOfScopePhrases(await getAllGemOutOfScopePhrases())
        : [];
    if (outOfScopePhrases.length) {
        logger.info(`gem scan: ${outOfScopePhrases.length} out of scope phrase(s) active`);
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
        outOfScope: 0,
        failedItems: 0,
    };

    try {
        await cleanupCachedSourceMediaForClosedTenders();

        driver = await openHeadlessFirefox({ label: "gem-scan" });

        for (let position = 0; position < keywordList.length; position++) {
            const entry = keywordList[position];
            const itemId = trackRun
                ? await createGemTenderScanRunItem({
                      run_id: runId,
                      position,
                      item_type: initialItemType(entry),
                      label: entry.keyword,
                      search_mode: entry.search_mode,
                      started_on: toDbDateTime(new Date()),
                  })
                : null;

            let result;
            try {
                result = await searchTendersByKeyword(driver, {
                    ...entry,
                    outOfScopePhrases,
                    scanUserId,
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
            totals.outOfScope += result.out_of_scope || 0;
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
                    out_of_scope_count: result.out_of_scope || 0,
                    error_message: result.error,
                    details: JSON.stringify(result.tenders),
                    finished_on: toDbDateTime(new Date()),
                });
            }

            if (trackRun) {
                await updateGemTenderScanRunById({
                    id: runId,
                    status: GEM_TENDER_SCAN_STATUSES.RUNNING,
                    tender_count: totals.inserted,
                    error_message: runSummary(totals),
                });
            }
        }

        let status = GEM_TENDER_SCAN_STATUSES.COMPLETED;
        if (totals.failedItems === totals.items) {
            status = GEM_TENDER_SCAN_STATUSES.FAILED;
        } else if (totals.failedItems > 0 || totals.failedTenders > 0) {
            status = GEM_TENDER_SCAN_STATUSES.COMPLETED_WITH_ERRORS;
        }

        if (trackRun) {
            await updateGemTenderScanRunById({
                id: runId,
                status,
                tender_count: totals.inserted,
                error_message: runSummary(totals),
                finished_on: toDbDateTime(new Date()),
            });
        }

        logger.info(
            `gem scan ${runId || "adhoc"} ${status} — ${runSummary(totals)} from ${keywordList.length} search(es)`,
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
                finished_on: toDbDateTime(new Date()),
            });
        }
    } finally {
        await quitDriver(driver, "gem-scan");
    }
}

/**
 * Queue a GeM scan on a single in-process chain (one browser at a time).
 * Returns a job-like handle for API compatibility ({ id }).
 */
export function enqueueGemScanJob({ runId, keywords, createdBy = null }) {
    const id = Number(runId) >= 1 ? Number(runId) : Date.now();
    queueTail = queueTail
        .then(() => runGemScan({ runId: Number(runId), keywords, createdBy }))
        .catch((error) => {
            const message = error instanceof Error ? error.message : String(error);
            logger.error(`gem scan queue error: ${message}`);
        });
    return { id };
}

export async function initGemScanRunner() {
    await recoverStaleGemTenderScanRuns({
        finished_on: toDbDateTime(new Date()),
    });
    logger.info("GeM scan runner ready");
}
