import { AuthError, RunLostError } from "./api.js";
import { color, log, shortError } from "./console.js";
import { downloadTenderFiles } from "./gem_files.js";
import { GemAllBidsPage } from "./gem_pom.js";

export const GEM_URL = "https://bidplus.gem.gov.in";
const HEARTBEAT_MS = 30000;
const PAUSE_BETWEEN_TENDERS_MS = 1500;
const BID_NUMBER = /^GEM\/\d{4}\/B\/\d+$/;

const pad = (number) => String(number).padStart(2, "0");

/** "27-12-2026 3:30 pm" on a GeM card -> "27-12-2026 03:30 PM" (what the API expects). */
function cardDateTime(text) {
    const match = String(text || "").match(/(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    return match ? `${pad(match[1])}-${pad(match[2])}-${match[3]} ${pad(match[4])}:${match[5]} ${match[6].toUpperCase()}` : null;
}

function cardDates(cardText) {
    return {
        start: cardDateTime(cardText.match(/Start\s*Date\s*:\s*([^\n]+)/i)?.[1]),
        end: cardDateTime(cardText.match(/End\s*Date\s*:\s*([^\n]+)/i)?.[1]),
    };
}

const isReverseAuction = (cardText) =>
    /RA\s*NO\s*:/i.test(cardText) || (/Bid\s*No\.?\s*:/i.test(cardText) && /GEM\/\d{4}\/R\//i.test(cardText));

/** Opens GeM and enters the keyword search (with the Bid End Date range) of the scheduled run. */
function searchOf(driver, run) {
    const page = new GemAllBidsPage(driver, GEM_URL);
    return {
        page,
        enter: () => page.prepareKeywordSearch({ keyword: run.keyword, exactSearch: false, start: run.start, end: run.end }),
    };
}

/** Presses Search; when GeM does not answer, refreshes the page and tries once more. */
async function searchGem({ page, enter }) {
    await enter();
    try {
        await page.clickSearch();
        await page.waitForSearchSettled();
    } catch (error) {
        log(color.yellow(`Search did not answer (${shortError(error)}); refreshing and trying once more`));
        await enter();
        await page.clickSearch();
        await page.waitForSearchSettled();
    }
    await page.bidCardContainer();
}

async function openNextPage(driver, page) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const before = await page.pageMarker();
            await page.clickNextPage();
            await page.waitForPageChange(before);
            await page.bidCardContainer();
            return;
        } catch (error) {
            log(color.yellow(`Next page did not load (attempt ${attempt}/3): ${shortError(error)}`));
            await driver.sleep(attempt * 5000);
        }
    }
    throw new Error("Could not open the next results page");
}

/**
 * Reads one result card and sends the tender with its files.
 * Returns the row to report when the card was not sent as a tender (reverse auction, no document, ...).
 */
async function handleCard({ page, driver, api, run, sentLog, card, cardText, pageNumber, seen }) {
    if (isReverseAuction(cardText)) return { kind: "ra", note: "Reverse auction" };
    const links = await page.cardBidDownloadLinks(card);
    if (!links.length) return { kind: "skipped", note: "No bid document link on the card" };
    const tenderId = (await links[0].getText()).trim().toUpperCase();
    if (!BID_NUMBER.test(tenderId)) return { kind: "skipped", note: "Not a bid number" };
    if (seen.has(tenderId)) return { tender_id: tenderId, kind: "skipped", note: "Listed twice in the results" };
    seen.add(tenderId);

    // Already sent with the same dates and categories: nothing to tell the server.
    const dates = cardDates(cardText);
    const sentDetails = { categories: run.category_ids, start: dates.start, end: dates.end };
    if (sentLog.isUnchanged(tenderId, sentDetails)) {
        return { tender_id: tenderId, kind: "existing", note: "Already sent, dates and categories unchanged" };
    }

    const bidUrl = new URL(await links[0].getAttribute("href"), GEM_URL).href;
    const { bid, scopeFiles } = await downloadTenderFiles({
        driver,
        gemUrl: GEM_URL,
        bidUrl,
        onScopeError: (url, error) => log(`${tenderId}: ${color.yellow(`scope file not downloaded (${shortError(error)})`)}`),
    });

    const form = new FormData();
    form.append("tender_id", tenderId);
    form.append("run_id", String(run.id));
    form.append("page", String(pageNumber));
    form.append("document_url", bidUrl);
    form.append("bid_document", new File([bid], `${tenderId.replace(/\W+/g, "_")}.pdf`, { type: "application/pdf" }));
    for (const file of scopeFiles) form.append("sow_documents", new File([file.buffer], file.name));
    if (dates.start) form.append("start_date_time", dates.start);
    if (dates.end) form.append("end_date_time", dates.end);

    // 409: another scan is adding the same tender right now. 502/503/504: the server (or the proxy in front of it) did not
    // answer in time but is usually still working on it. Either way: wait a little and send again.
    const TRY_AGAIN = [409, 502, 503, 504];
    let result = await api.ingest(form);
    for (let attempt = 1; attempt <= 4 && TRY_AGAIN.includes(result.status); attempt++) {
        await driver.sleep(attempt * 3000);
        result = await api.ingest(form);
    }
    const { status, body } = result;
    if (status === 200 && body?.ok) {
        const ai = body.ai?.pending
            ? "AI running on the server"
            : body.ai?.status
            ? `AI: ${body.ai.status}${body.ai.applied ? " (applied)" : ""}`
            : body.ai?.skipped
              ? `AI skipped: ${body.ai.skipped}`
              : body.ai?.error
                ? color.yellow(`AI error: ${body.ai.error}`)
                : "";
        // An AI error is not recorded, so the tender is sent again on the next scan.
        if (!body.ai?.error) await sentLog.record(tenderId, sentDetails);
        log(`${tenderId}: ${color.green(body.outcome)} · ${scopeFiles.length} scope file(s)${body.dates_updated ? " · dates updated" : ""} · ${ai}`);
    } else {
        // The server has already put this tender on the scan as failed.
        log(`${tenderId}: ${color.red(`failed (HTTP ${status})`)} ${body?.error || ""}`);
    }
    return null;
}

/**
 * Runs one scheduled scan: search GeM, then every tender of every page, reporting total / processed after each.
 * Returns "done" or "stopped" (the user pressed Stop). Throws when the scan cannot go on.
 */
export async function runScan({ driver, api, run, sentLog }) {
    const state = { total: 0, processed: 0 };
    const report = (row) => api.progress(run.id, { ...state, row });
    const heartbeat = setInterval(() => report().catch(() => {}), HEARTBEAT_MS);
    try {
        const search = searchOf(driver, run);
        const { page } = search;
        await searchGem(search);
        if (await page.isNoDataFoundVisible()) {
            log("GeM has no tenders for this search.");
            await report();
            return "done";
        }
        state.total = (await page.readRecordsSummary())?.total || 0;
        const expectedPages = await page.getLastPageNumber();
        log(`GeM reports ${state.total} tender(s) over ~${expectedPages} page(s)`);
        if (await report()) return "stopped";

        const seen = new Set();
        for (let pageNumber = 1; pageNumber <= expectedPages + 2; pageNumber++) {
            const shown = await page.readRecordsSummary();
            if (state.total && shown && shown.total !== state.total) {
                throw new Error(`GeM showed a different list (${shown.total} records instead of ${state.total})`);
            }
            const cardCount = (await page.bidCards()).length;
            log(color.bold(`Page ${pageNumber}`) + color.dim(` — ${cardCount} bids`));
            for (let index = 0; index < cardCount; index++) {
                const card = (await page.bidCards())[index];
                if (!card) continue;
                let row = null;
                try {
                    row = await handleCard({ page, driver, api, run, sentLog, card, cardText: await card.getText(), pageNumber, seen });
                } catch (error) {
                    if (error instanceof AuthError || error instanceof RunLostError) throw error;
                    log(`page ${pageNumber} #${index + 1}: ${color.red(`failed — ${shortError(error)}`)}`);
                    row = { kind: "failed", note: shortError(error).slice(0, 280) };
                }
                if (row) log(`page ${pageNumber} #${index + 1}: ${color.dim(row.note)}`);
                state.processed += 1;
                if (await report(row && { page: pageNumber, ...row })) return "stopped";
                await driver.sleep(PAUSE_BETWEEN_TENDERS_MS);
            }
            if (!(await page.hasNextPage())) break;
            await openNextPage(driver, page);
        }
        return "done";
    } finally {
        clearInterval(heartbeat);
    }
}
