import { logger } from "@hammerbyte/utils";
import { openHeadlessFirefox, quitDriver } from "../libs/gem_browser.js";
import { downloadTenderFiles } from "../libs/gem_tender_downloads.js";
import { GemAllBidsPage, GemPage } from "../libs/tenderer/gem_pom.js";
import { addGemTenderFromFiles, parseGemCardDateTime } from "../libs/tenderer/gem_tender_processor.js";
import { runIngestAiAnalysis } from "./gem_tender_ingest.js";

const GEM_URL = "https://bidplus.gem.gov.in";
const BID_NUMBER = /^GEM\/\d{4}\/B\/\d+$/i;
const NO_REVERSE_AUCTION = (cardText) => !/RA\s*NO\s*:/i.test(cardText) && !/GEM\/\d{4}\/R\//i.test(cardText);

let queue = Promise.resolve();

/** Opens GeM, enters the search and presses Search; when GeM does not answer, refreshes and tries once more. */
async function searchGem(driver, query) {
    const isBidNumber = BID_NUMBER.test(query);
    const page = isBidNumber ? new GemPage(driver, GEM_URL) : new GemAllBidsPage(driver, GEM_URL);
    const enter = async () => {
        await page.open();
        if (isBidNumber) {
            await page.setBidNumber(query);
        } else {
            await page.selectSearchType(false);
            await page.setKeyword(query);
        }
    };
    await enter();
    try {
        await page.clickSearch();
        await page.waitForSearchSettled();
    } catch {
        await enter();
        await page.clickSearch();
        await page.waitForSearchSettled();
    }
    await page.bidCardContainer();
    return page;
}

/** First result card that is a tender (not a reverse auction) with its bid number, link and card dates. */
async function firstTenderOf(page) {
    if (await page.isNoDataFoundVisible()) return null;
    const count = (await page.bidCards()).length;
    for (let index = 0; index < count; index++) {
        const card = (await page.bidCards())[index];
        const cardText = await card.getText();
        if (!NO_REVERSE_AUCTION(cardText)) continue;
        const [link] = await page.cardBidDownloadLinks(card);
        if (!link) continue;
        const tenderId = (await link.getText()).trim().toUpperCase();
        if (!BID_NUMBER.test(tenderId)) continue;
        return {
            tenderId,
            href: await link.getAttribute("href"),
            cardDates: {
                start: parseGemCardDateTime(cardText.match(/Start\s*Date\s*:\s*([^\n]+)/i)?.[1]),
                end: parseGemCardDateTime(cardText.match(/End\s*Date\s*:\s*([^\n]+)/i)?.[1]),
            },
        };
    }
    return null;
}

/** One search text: the first matching tender is added the way a scan adds it. */
async function addFirstTenderOfSearch({ driver, query, currentUser, runAiAnalysis }) {
    const page = await searchGem(driver, query);
    const tender = await firstTenderOf(page);
    if (!tender) {
        logger.info(`Add tender "${query}": nothing found on GeM`);
        return;
    }
    const bidUrl = new URL(tender.href, GEM_URL).href;
    const { bid, scopeFiles } = await downloadTenderFiles({
        driver,
        gemUrl: GEM_URL,
        bidUrl,
        onScopeError: (url, error) => logger.error(`Add tender ${tender.tenderId}: scope file ${url} not downloaded: ${error}`),
    });
    const added = await addGemTenderFromFiles({
        tenderId: tender.tenderId,
        bidBuffer: bid,
        specFiles: scopeFiles,
        cardDates: tender.cardDates,
        document: bidUrl,
        scanUserId: currentUser.id,
    });
    logger.info(`Add tender "${query}": ${tender.tenderId} ${added.outcome}${added.error ? ` (${added.error})` : ""}`);
    if (runAiAnalysis && added.tenderRowId) {
        const ai = await runIngestAiAnalysis({ tenderRowId: added.tenderRowId, currentUser });
        logger.info(`Add tender ${tender.tenderId}: AI ${JSON.stringify(ai).slice(0, 200)}`);
    }
}

/**
 * Add tenders by searching GeM in a headless browser of this server (the Add tenders box).
 * Runs in the background, one batch after another; nothing is recorded in the scan History.
 */
export function addGemTendersBySearch({ queries, currentUser, runAiAnalysis }) {
    queue = queue
        .then(async () => {
            const driver = await openHeadlessFirefox({ label: "gem-add-tender" });
            try {
                for (const query of queries) {
                    try {
                        await addFirstTenderOfSearch({ driver, query, currentUser, runAiAnalysis });
                    } catch (error) {
                        logger.error(`Add tender "${query}" failed: ${error}`);
                    }
                }
            } finally {
                await quitDriver(driver, "gem-add-tender");
            }
        })
        .catch((error) => logger.error(`Add tenders batch failed: ${error}`));
}
