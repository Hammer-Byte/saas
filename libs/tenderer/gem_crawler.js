import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import { join } from "path";
import { logger } from "@hammerbyte/utils";
import { toDbDateTime } from "../date.js";
import { normalizeIndianPhone } from "../phone.js";
import {
    NO_IN_SCOPE_PHRASE_REASON,
    markTenderOutOfScopeFromScan,
    pickTopCategoriesByKeywords,
} from "../gem_in_scope.js";
import { GEM_SEARCH_MODES, GemAllBidsPage, GemPage } from "./gem_pom.js";
import {
    createGemTender,
    getAllGemTenderIds,
    getGemTendersMissingExtractedText,
    updateGemTenderById,
    updateGemTenderDatesById,
    updateGemTenderExtractedScopeById,
    updateGemTenderScanDetailsById,
} from "../../db/gem_tenders.js";
import {
    gemTenderTypeFlagsFromCategoryKinds,
    gemTenderTypeIsUnset,
} from "../../constants.js";
import { replaceGemTenderAssignedCategories } from "../../db/gem_tender_assigned_categories.js";
import { createGemTenderActivity } from "../../db/gem_tender_activities.js";
import { toGemDisplayDate } from "../gem_scan_dates.js";
import {
    buildCombinedExtractedText,
    mediaPdfPathIfPresent,
    readPdfDigitalText,
} from "../gem_pdf_text.js";
import {
    enrichSpecificationLinksWithMedia,
    ensureBidDocumentMedia,
} from "../gem_tender_source_files.js";

const DELAY_SHORT = 1000;

const GEM_URL = "https://bidplus.gem.gov.in";
const TENDERS_DIRECTORY = "downloaded_tenders";
const GEM_BID_NUMBER = /^GEM\/\d{4}\/B\/\d+$/i;
const GEM_RA_NUMBER = /^GEM\/\d{4}\/R\/\d+$/i;

/**
 * Per-property ordered regex lists. Scan tries each pattern in order and stops
 * at the first capture (group 1 unless noted). More patterns = higher hit rate.
 */
const PROPERTY_REGEXES = {
    end_date_time: [
        /Bid End Date\/Time\s+(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})/,
        /RA End Date\/Time\s+(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})/,
    ],
    start_date_time: [
        // Most common GeM layout: date sits between "Bid Opening" and "Date/Time".
        /Bid Opening[\s\S]{0,80}?(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})[\s\S]{0,40}?Date\/Time/i,
        /Bid Opening[\s\S]{0,40}?Date\/Time\s+(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})/i,
        /Bid Opening[\s\S]{0,120}?(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})/i,
        /RA Start Date\/Time\s+(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})/,
    ],
    hod_email: [
        /HOD\s*Email\s*id\s*:?\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
        /HOD[\s\S]{0,40}?Email\s*(?:id|ID)\s*:?\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
    ],
    buyer_email: [
        /Buyer\s*Email\s*id\s*:?\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
        /Buyer[\s\S]{0,40}?Email\s*(?:id|ID)\s*:?\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
        /Email\s*ID\s*:\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
    ],
    buyer_name: [
        /(?:Buyer\s*Name|Name\s*of\s*(?:the\s*)?Buyer)\s*:?\s*([^\n|;]+)/i,
        /(?:^|\||\n)\s*(?:पद\s*\|)?Designation\s*:\s*([^\n|;]+)/i,
    ],
    buyer_phone: [
        /Contact\s*No\.?\s*:\s*([0-9][0-9\-\s/]{6,24})/i,
        /(?:Mobile|Phone)\s*(?:No\.?|Number)?\s*:?\s*([0-9][0-9\-\s+/]{6,24})/i,
    ],
    required_minimum_average_turnover: [
        /Minimum Average Annual Turnover[\s\S]{0,120}?(\d+(?:\.\d+)?\s*Lakh\s*\(s\))/i,
        // GeM often puts the value between "Annual" and "Turnover of the bidder".
        /Minimum Average Annual\s+(\d+(?:\.\d+)?\s*Lakh\s*\(s\))\s*Turnover/i,
        /Minimum Average Annual[\s\S]{0,60}?(\d+(?:\.\d+)?\s*Lakh\s*\(s\))[\s\S]{0,60}?Turnover of the bidder/i,
        /Minimum Average Annual\s+(\d+(?:\.\d+)?\s*Crore\s*\(s\))\s*Turnover/i,
        /Minimum Average Annual Turnover[\s\S]{0,120}?(\d+(?:\.\d+)?\s*Crore\s*\(s\))/i,
        // OEM turnover value often appears on the line above the English label.
        /(\d+(?:\.\d+)?\s*Lakh\s*\(s\))[\s\S]{0,100}?OEM Average Turnover\s*\(Last 3 Years\)/i,
        /OEM Average Turnover\s*\(Last 3 Years\)[\s\S]{0,100}?(\d+(?:\.\d+)?\s*Lakh\s*\(s\))/i,
        /(\d+(?:\.\d+)?\s*Crore\s*\(s\))[\s\S]{0,100}?OEM Average Turnover\s*\(Last 3 Years\)/i,
    ],
    required_past_experice_years: [
        /Years of Past Experience Required[\s\S]{0,80}?(\d+\s*Year\s*\(s\))/i,
        /Years of Past Experience Required for[\s\S]{0,40}?(\d+\s*Year\s*\(s\))/i,
        /Past Experience Required for[\s\S]{0,40}?(\d+\s*Year\s*\(s\))/i,
        /Years of Past Experience Required[\s\S]{0,100}?(\d+)\s*Year/i,
        /Years of Past Experience required[\s\S]{0,80}?(\d+)\s*(?:years?|Year)/i,
    ],
    // Global + last match: GeM often repeats the row; final Bid Details hit wins.
    mse_experience_relaxation: [
        /MSE Relaxation for Years Of Experience[\s\S]{0,40}?(?<![A-Za-z])((?:Yes|No)(?:\s*\|\s*(?:Complete|All|Partial))?)(?![A-Za-z])/gi,
        /(?:MSE|\u090F\u092E\u090F\u0938\u0908|\u090F\u092E\s*\u090F\u0938\s*\u0908)(?!\s+Purchase)[\s\S]{0,120}?(?<![A-Za-z])((?:Yes|No)(?:\s*\|\s*(?:Complete|All|Partial))?)(?![A-Za-z])/gi,
    ],
    mse_turnover_relaxation: [
        /Startup Relaxation for Years Of[\s\S]{0,60}?(?<![A-Za-z])((?:Yes|No)(?:\s*\|\s*(?:Complete|All|Partial))?)(?![A-Za-z])/gi,
        /(?:Startup|Start-up|\u0938\u094D\u091F\u093E\u0930\u094D\u091F\u0905\u092A|\u0938\u094D\u091F\u093E\u0930\u094D\u091F[\s-]*\u0905\u092A)[\s\S]{0,120}?(?<![A-Za-z])((?:Yes|No)(?:\s*\|\s*(?:Complete|All|Partial))?)(?![A-Za-z])/gi,
    ],
    scope_of_work_file: [
        /Scope\s+of\s+Work\s*:?\s*([0-9]+\.pdf)/gi,
        /Scope\s*Of\s*Work\s*\(?SOW\)?\s*:?\s*([0-9]+\.pdf)/gi,
        /Scope\s+of\s+Work\s*:?\s*([A-Za-z0-9._-]+\.pdf)/gi,
        /(?:SOW|S\.O\.W\.?)\s*:?\s*([0-9]+\.pdf)/gi,
        /(?:Additional\s+)?(?:Scope|Specification)\s+(?:of\s+Work\s+)?Document\s*:?\s*([0-9A-Za-z._-]+\.pdf)/gi,
        /Scope\s+of\s+Work\s*:?\s*([0-9A-Za-z._-]+\.(?:docx?|pdf))/gi,
    ],
    /** URI path / query snippets matched against embedded GeM links (order = preference). */
    specification_document_uri: [
        /Scopework_/i,
        /\/SOW_/i,
        /SCOPE_ATC_/i,
        /fileDownloadPath=/i,
        /SpecificationDocument/i,
        /downloadBuyerDoc/i,
        /\/swspec_/i,
        /\/BoqDocument\/[^?\s]+\.pdf/i,
        /AdditionalSpecification/i,
        /BuyerDoc/i,
        /catalogueDocs/i,
        /upload_nas\/[^?\s]+\/biddoc\//i,
        /slafds\?/i,
        /downloadFile/i,
    ],
    quantity: [
        /Total\s*(?:Quantity|Qty)\s*[:=\u00a0\-]*([\d,]+(?:\.\d+)?)/i,
        /Total\s*(?:Quantity|Qty)[^\d\n]{0,80}\n[^\d\n]{0,40}([\d,]+(?:\.\d+)?)/i,
        /\bBid\s*(?:Quantity|Qty)\s*[:=\-]?\s*([\d,]+(?:\.\d+)?)/i,
        /Total\s*Qty\.?\s*[:=\-]?\s*([\d,]+(?:\.\d+)?)/i,
        /Quantity\s*\(Nos\.?\)\s*[:=\-]?\s*([\d,]+(?:\.\d+)?)/i,
        /\bQty\.?\s*[:=\-]\s*([\d,]+(?:\.\d+)?)/i,
        /मा\s*ा\s*\/\s*Quantity[^\d]{0,40}([\d,]+(?:\.\d+)?)/i,
        /\(\s*([\d,]+)\s*Nos\.?\s*\)/i,
        /\(\s*([\d,]+)\s*(?:pieces?|units?)\s*\)/i,
    ],
    /** Direct EMD amount captures (tried before section-window logic). */
    emd_amount: [
        /EMD\s*Amount\s*[:=\-]?\s*([\d,]+(?:\.\d+)?)/i,
        /\/\s*EMD\s*[:=\-]?\s*([\d,]+(?:\.\d+)?)/i,
        /EMD\s*AMOUNT\s+IS\s+([\d,]+(?:\.\d+)?)\s*INR/i,
        /Earnest\s+Money\s+Deposit\s*[:=\-]?\s*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/i,
        /ईएमड[^\n\/]{0,12}\/\s*EMD\s*Amount\s*[:=\-]?\s*([\d,]+(?:\.\d+)?)/i,
        /EMD\s*Amount\s*[:=\-]?\s*Rs\.?\s*([\d,]+(?:\.\d+)?)/i,
        /EMD\s*\(INR\)\s*[:=\-]?\s*([\d,]+(?:\.\d+)?)/i,
    ],
    emd_detail: [/EMD\s*Detail/i, /ईएमड\s*ववरण\s*\/\s*EMD\s*Detail/i],
    emd_section_end: [
        /ePBG\s*Detail/i,
        /ईपीबीजी\s*ववरण\s*\/\s*ePBG\s*Detail/i,
        /Bid\s+splitting/i,
        /MII\s+Purchase/i,
        /MSE\s+Purchase/i,
    ],
    emd_required_no: [/Required\s+No/i, /आव\s*यकता\s*\/\s*Required\s+No/i],
    emd_amount_label: [
        /EMD\s*Amount/gi,
        /\/\s*EMD\b/gi,
        /ईएमड[^\n\/]{0,12}\/\s*EMD\s*Amount/gi,
    ],
};

/** Structural / multi-step helpers (not simple first-capture properties). */
const TENDER_DETAIL_REGEXES = {
    EMAIL: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
    /** GeM list card with Bid No → RA No — skip whole card. */
    RA_CARD_NO: /RA\s*NO\s*:/i,
    BID_CARD_NO: /Bid\s*No\.?\s*:/i,
    BUYER_DETAILS_SECTION:
        /Buyer\s*Details([\s\S]{0,5000}?)(?:Seller\s*Details|Product\s*Details|$)/i,
    YES_FLAG: /^\s*Yes/i,
    NO_FLAG: /^\s*No/i,
    DOCUMENT_REQUIRED: /Document required/i,
    ASKED_DOCUMENTS:
        /((?:Experience Criteria|Bidder Turnover|Certificate \(Requested in ATC\)|OEM Authorization Certificate|Additional Doc \d+ \(Requested in ATC\)|OEM Annual Turnover)(?:,\s*(?:Experience Criteria|Bidder Turnover|Certificate \(Requested in ATC\)|OEM Authorization Certificate|Additional Doc \d+ \(Requested in ATC\)|OEM Annual Turnover))*)/,
    SKIP_VALUE: /Years of Past Experience|MSE|Startup|Document required/i,
    DEVANAGARI_START: /^[\u0900-\u097F]/,
    // Complex quantity layouts (summing / table strategies after PROPERTY_REGEXES.quantity).
    ITEM_PIECES_LINE: /^.{0,160}?\(\s*([\d,]+)\s*(?:pieces?|units?)\s*\)\s*$/i,
    ITEM_PIECES_ONLY: /^\(\s*([\d,]+)\s*(?:pieces?|units?)\s*\)$/i,
    CONSIGNEES_SECTION: /Consignees\/Reporting Officer(?:\s+and\s+Quantity)?/gi,
    CONSIGNEE_QTY_ROW: /^\s*\d+\s+.+\s+(\d{1,7})\s+(\d{1,4})\s*$/gm,
    CONSIGNEE_QTY_DAYS_ONLY: /^\s*(\d{1,7})\s+(\d{1,4})\s*$/gm,
    SERVICE_CONSIGNEE_COLUMN:
        /\/\s*Number of|\/\s*Quantity of|each\s+Asset|for\s+AMC|Number of Devices|Resources\s+to/i,
    SERVICE_CONSIGNEE_QTY_ROW:
        /^\s*\d+\s+[A-Za-z*][^\n/]{3,}?\s+(\d{1,7})\s*(?:Resident engineers|N\/A)?\s*$/gm,
    RESOURCE_HIRE_MARKERS: /Resources\s+to[\s\S]{0,80}?be\s+hired/i,
    RESOURCE_QTY_ROW:
        /^\s*\d+\s+[^\n]*?\*{3,}[^\n]*?\*{3,}[^\n]*?\s+(\d{1,6})\b/gm,
    SERVICE_ITEM_DOC_MARKERS:
        /Annual Maintenance|Maintenance Contract|each\s+Asset|for\s+AMC|Networking Devices|Custom Bid for Services|Hiring of Agency|Milestone basis|SLA Based|OFC Maintenance|GlobalTenderCategory|Ambulance|Systems\/Equipments/i,
    SERVICE_ITEM_PAREN_SAME: /\(\s*([\d,]+)\s*\)\s*$/,
    SERVICE_ITEM_PAREN_ONLY: /^\(\s*([\d,]+)\s*\)$/,
    SERVICE_ITEM_PAREN_OPEN: /\(\s*$/,
    SERVICE_ITEM_PAREN_CLOSE: /^([\d,]+)\s*\)$/,
    ATC_QTY_NOS: /\b([\d,]+(?:\.\d+)?)\s*Nos\.?\b/gi,
    EMD_MONEY_NUMBER: /([\d,]{2,}(?:\.\d+)?)/g,
    EMD_APPLICABLE_PROSE: /will\s+be\s+applicable/i,
};

/** Try each regex in order; return first non-empty capture (default group 1). */
function firstCaptureFromRegexList(text, patterns, { group = 1, pick = "first" } = {}) {
    const source = String(text || "");
    if (!Array.isArray(patterns) || !patterns.length) {
        return null;
    }
    for (const pattern of patterns) {
        if (!pattern) continue;
        if (pick === "last" || pattern.global) {
            const flags = pattern.flags.includes("g")
                ? pattern.flags
                : `${pattern.flags}g`;
            const globalRe = new RegExp(pattern.source, flags);
            const matches = [...source.matchAll(globalRe)];
            const chosen = pick === "last" ? matches.at(-1) : matches[0];
            const value = chosen?.[group];
            if (value != null && String(value).trim()) {
                return String(value).replace(/\s+/g, " ").trim();
            }
            continue;
        }
        const match = source.match(pattern);
        const value = match?.[group];
        if (value != null && String(value).trim()) {
            return String(value).replace(/\s+/g, " ").trim();
        }
    }
    return null;
}

/** Collect all non-empty captures across every pattern (for multi-file SoW labels). */
function allCapturesFromRegexList(text, patterns, { group = 1 } = {}) {
    const source = String(text || "");
    const values = [];
    const seen = new Set();
    for (const pattern of patterns || []) {
        if (!pattern) continue;
        const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
        const globalRe = new RegExp(pattern.source, flags);
        for (const match of source.matchAll(globalRe)) {
            const value = match?.[group];
            if (value == null) continue;
            const normalized = String(value).replace(/\s+/g, " ").trim();
            if (!normalized || seen.has(normalized.toLowerCase())) continue;
            seen.add(normalized.toLowerCase());
            values.push(normalized);
        }
    }
    return values;
}

const sleep = (driver, ms) => driver.sleep(ms);

const tenderFileName = (tenderId) =>
    `${Buffer.from(String(tenderId), "utf8").toString("base64url")}.pdf`;

async function ensureTenderStorage() {
    await mkdir(TENDERS_DIRECTORY, { recursive: true });
}

async function removeLocalTenderPdf(tenderFile, tenderId = null) {
    if (!tenderFile) {
        return;
    }
    const label = tenderId || tenderFile;
    try {
        await unlink(tenderFile);
        logger.info(`Deleted local tender PDF after processing: ${label}`);
    } catch (error) {
        if (error?.code === "ENOENT") {
            logger.info(`Local tender PDF already absent after processing: ${label}`);
            return;
        }
        logger.error(`Failed to delete local tender PDF ${label}: ${error}`);
    }
}

// GeM's firewall drops requests whose User-Agent doesn't match the browser session.
const FALLBACK_USER_AGENT =
    "Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0";
const driverUserAgents = new WeakMap();

const getDriverUserAgent = async (driver) => {
    if (driverUserAgents.has(driver)) {
        return driverUserAgents.get(driver);
    }
    let userAgent = FALLBACK_USER_AGENT;
    try {
        const value = await driver.executeScript("return navigator.userAgent");
        if (value && typeof value === "string") {
            userAgent = value;
        }
    } catch (error) {
        logger.error(`Failed to read browser user agent: ${error}`);
    }
    driverUserAgents.set(driver, userAgent);
    return userAgent;
};

/** Cookie + User-Agent from the live browser session, for out-of-browser GeM downloads. */
const getGemSessionHeaders = async (driver) => {
    const cookies = await driver.manage().getCookies();
    return {
        cookieHeader: cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; "),
        userAgent: await getDriverUserAgent(driver),
    };
};

const isPdfBuffer = (buffer) => buffer?.subarray(0, 5).toString("latin1") === "%PDF-";

const fetchTenderPdfDirect = async (document, { cookieHeader, userAgent }) => {
    const response = await fetch(document, {
        headers: {
            Cookie: cookieHeader,
            "User-Agent": userAgent,
            Referer: GEM_URL,
            Accept: "application/pdf,*/*",
        },
    });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!isPdfBuffer(buffer)) {
        const contentType = (response.headers.get("content-type") || "").toLowerCase();
        throw new Error(
            `not a PDF (content-type: ${contentType || "unknown"}, header: ${JSON.stringify(buffer.subarray(0, 5).toString("latin1"))})`,
        );
    }
    return buffer;
};

const fetchTenderPdfInBrowser = async (driver, document) => {
    const result = await driver.executeAsyncScript(
        `
        const done = arguments[arguments.length - 1];
        fetch(arguments[0], { credentials: "include" })
            .then(async (response) => {
                if (!response.ok) {
                    done({ error: "HTTP " + response.status });
                    return;
                }
                const blob = await response.blob();
                const reader = new FileReader();
                reader.onload = () => done({ dataUrl: String(reader.result || "") });
                reader.onerror = () => done({ error: "read failed" });
                reader.readAsDataURL(blob);
            })
            .catch((error) => done({ error: String(error) }));
        `,
        document,
    );
    if (!result || result.error) {
        throw new Error(result?.error || "in-browser fetch failed");
    }
    const base64 = String(result.dataUrl || "").split(",")[1] || "";
    const buffer = Buffer.from(base64, "base64");
    if (!isPdfBuffer(buffer)) {
        throw new Error("in-browser fetch did not return a PDF");
    }
    return buffer;
};

const downloadTender = async (driver, tender) => {
    const tenderId = (await tender.getText()).trim();
    const href = await tender.getAttribute("href");
    const document = new URL(href, GEM_URL).href;

    const sessionHeaders = await getGemSessionHeaders(driver);

    let buffer;
    try {
        buffer = await fetchTenderPdfDirect(document, sessionHeaders);
    } catch (directError) {
        logger.info(
            `Direct PDF download failed for ${tenderId} (${directError.message}); retrying in browser`,
        );
        try {
            buffer = await fetchTenderPdfInBrowser(driver, document);
        } catch (browserError) {
            throw new Error(
                `PDF download failed: ${directError.message}; in-browser: ${browserError.message}`,
            );
        }
    }

    const tenderFile = join(TENDERS_DIRECTORY, tenderFileName(tenderId));
    await writeFile(tenderFile, buffer);
    logger.info(`Saved tender PDF: ${tenderId}`);
    return { tenderFile, document, buffer, sessionHeaders };
};

/**
 * True when Next is a link; on GeM's real last page it's a span.
 * Try 1 clicks Next; later tries refresh GeM, re-enter the dates and jump back to the page (waits grow only after the first quick tries).
 */
// GeM drops connections when it is hit too fast; the pager is an AJAX call from the same browser,
// so Next fails too (and the pager can even disappear). Waiting and retrying lets the block lift
// instead of ending the whole scan.
// Try 1 clicks Next. Every later try refreshes GeM, enters the dates again and jumps back to the wanted
// page; the first two of those run at once, the rest wait a little longer each time.
const NEXT_PAGE_WAITS_MS = [0, 0, 5000, 15000, 60000, 180000];

/**
 * Opens the next results page. Returns false ONLY when the results really are finished
 * (`moreExpected` false). A missing Next link while the summary says more records remain is a
 * broken pager, never "last page": it is retried, then the search is reopened at that page.
 * Try 1 clicks Next; later tries refresh GeM, re-enter the dates and jump back to the page (waits grow only after the first quick tries).
 */
const goToNextPage = async (
    driver,
    page,
    currentPageNumber = null,
    { onWait = null, moreExpected = false, reopen = null } = {},
) => {
    if (!moreExpected && !(await page.hasNextPage())) {
        return false;
    }
    let before = await page.pageMarker();
    let lastError = null;
    for (let attempt = 1; attempt <= NEXT_PAGE_WAITS_MS.length; attempt++) {
        try {
            logger.info(`[scan] next page: attempt ${attempt}/${NEXT_PAGE_WAITS_MS.length}`);
            if (NEXT_PAGE_WAITS_MS[attempt - 1] > 0) {
                logger.info(`[scan] next page: waiting ${NEXT_PAGE_WAITS_MS[attempt - 1] / 1000}s before retrying`);
                onWait?.(NEXT_PAGE_WAITS_MS[attempt - 1], attempt);
                await sleep(driver, NEXT_PAGE_WAITS_MS[attempt - 1]);
            }
            const pagerMissing = !(await page.hasNextPage());
            if (pagerMissing && !moreExpected) {
                return false;
            }
            if ((pagerMissing || attempt >= 2) && reopen) {
                logger.info(`[scan] next page: ${pagerMissing ? "pager is gone" : "Next did not work"}; refreshing GeM, entering the dates again and jumping to page ${currentPageNumber + 1}`);
                await reopen(currentPageNumber + 1);
                logger.info(`[scan] next page: reopened at page ${currentPageNumber + 1}`);
                return true;
            }
            if (pagerMissing) {
                throw new Error("the pager disappeared while more results remain");
            }
            if (attempt % 3 === 0 && currentPageNumber) {
                if (!(await page.clickPageNumber(currentPageNumber + 1))) {
                    throw new Error(`pager has no link for page ${currentPageNumber + 1}`);
                }
            } else {
                await page.clickNextPage();
            }
            logger.info(`[scan] next page: clicked, waiting for the page to change (marker before: ${before})`);
            await page.waitForPageChange(before);
            await page.bidCardContainer();
            return true;
        } catch (error) {
            lastError = error;
            logger.info(
                `Next page did not load (attempt ${attempt}/${NEXT_PAGE_WAITS_MS.length}): ${error.message || error}`,
            );
            before = await page.pageMarker().catch(() => before);
        }
    }
    throw new Error(`Next page did not load: ${lastError?.message || lastError}`);
};

const cleanValue = (value) => value?.replace(/\s+/g, " ").trim() || null;

/** "Yes | Complete" / "Yes | All" / "Yes | Partial" / "Yes" → true; "No…" → false; missing → null. */
function parseYesNoFlag(value) {
    const text = cleanValue(value);
    if (!text) {
        return null;
    }
    if (TENDER_DETAIL_REGEXES.YES_FLAG.test(text)) {
        return true;
    }
    if (TENDER_DETAIL_REGEXES.NO_FLAG.test(text)) {
        return false;
    }
    return null;
}

const valueAfterLabel = (text, label) => {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const sameLine = text.match(new RegExp(`${escaped}\\s{2,}([^\\n]+)`, "i"));
    if (sameLine?.[1]) {
        const value = cleanValue(sameLine[1]);
        if (
            value &&
            !TENDER_DETAIL_REGEXES.DEVANAGARI_START.test(value) &&
            !TENDER_DETAIL_REGEXES.SKIP_VALUE.test(value)
        ) {
            return value;
        }
    }
    return null;
};

const extractDocumentsRequired = (text) => {
    const docsIdx = text.search(TENDER_DETAIL_REGEXES.DOCUMENT_REQUIRED);
    if (docsIdx < 0) return null;

    const window = text.slice(Math.max(0, docsIdx - 500), docsIdx + 250).replace(/\s+/g, " ");
    const match = window.match(TENDER_DETAIL_REGEXES.ASKED_DOCUMENTS);

    return cleanValue(match?.[1]);
};

function normalizePhoneValue(value) {
    const raw = cleanValue(value);
    if (!raw) return null;
    return normalizeIndianPhone(raw);
}

function buyerDetailsBlock(text) {
    const match = String(text || "").match(TENDER_DETAIL_REGEXES.BUYER_DETAILS_SECTION);
    return match?.[1] || "";
}

function extractBuyerContactFields(text) {
    const source = String(text || "");
    const buyerBlock = buyerDetailsBlock(source);

    const hod_email =
        firstCaptureFromRegexList(source, PROPERTY_REGEXES.hod_email) || null;

    const buyer_email =
        firstCaptureFromRegexList(source, PROPERTY_REGEXES.buyer_email) ||
        firstCaptureFromRegexList(buyerBlock, PROPERTY_REGEXES.buyer_email) ||
        null;

    // Only read phones from Buyer Details so Seller / consignee numbers are ignored.
    const buyer_phone =
        normalizePhoneValue(
            firstCaptureFromRegexList(buyerBlock, PROPERTY_REGEXES.buyer_phone),
        ) || null;

    // Prefer explicit buyer name; contract PDFs usually only expose Designation.
    const buyer_name =
        firstCaptureFromRegexList(source, PROPERTY_REGEXES.buyer_name) ||
        firstCaptureFromRegexList(buyerBlock, PROPERTY_REGEXES.buyer_name) ||
        null;

    return { hod_email, buyer_email, buyer_phone, buyer_name };
}

function extractUrisFromPdfBuffer(buffer) {
    const text = Buffer.from(buffer).toString("latin1");
    const uris = new Set();

    const uriLiteral = /\/URI\s*\(([^)]+)\)/g;
    let match;
    while ((match = uriLiteral.exec(text))) {
        const uri = match[1]
            .replace(/\\\(/g, "(")
            .replace(/\\\)/g, ")")
            .replace(/\\\//g, "/");
        if (/^https?:\/\//i.test(uri)) {
            uris.add(uri);
        }
    }

    const plainHttp = /https?:\/\/[a-zA-Z0-9._~:/?#\[\]@!$&'()*+,;=%\-]+/g;
    while ((match = plainHttp.exec(text))) {
        const uri = match[0].replace(/[.,;)\]]+$/, "");
        if (/gem\.gov\.in/i.test(uri)) {
            uris.add(uri);
        }
    }

    return [...uris];
}

function uriMatchesSpecificationPatterns(uri) {
    const value = String(uri || "");
    for (const pattern of PROPERTY_REGEXES.specification_document_uri || []) {
        if (pattern.test(value)) {
            return true;
        }
    }
    return false;
}

function extractSpecificationLinks({ buffer, pdfText }) {
    const uris = extractUrisFromPdfBuffer(buffer);
    const links = [];
    const seen = new Set();

    const pushLink = (label, url) => {
        if (!url || seen.has(url)) return;
        seen.add(url);
        links.push({ label, url });
    };

    const scopeFiles = allCapturesFromRegexList(
        pdfText,
        PROPERTY_REGEXES.scope_of_work_file,
    );

    for (const fileName of scopeFiles) {
        const matchedUri = uris.find((uri) =>
            uri.toLowerCase().includes(String(fileName).toLowerCase()),
        );
        if (matchedUri) {
            pushLink(`Scope of Work: ${fileName}`, matchedUri);
        }
    }

    // Ordered URI patterns from PROPERTY_REGEXES — collect matching GeM docs for AI/SoW.
    for (const uri of uris) {
        if (!uriMatchesSpecificationPatterns(uri)) {
            continue;
        }
        // Skip generic GTC / OM policy downloads — not tender SoW.
        if (/pdfByDate|downloadOmppdfile|gtc\/pdf/i.test(uri)) {
            continue;
        }
        let label = "Scope of Work / Specification Document";
        if (/Scopework_|\/SOW_|SCOPE_ATC_|scope.?of.?work/i.test(uri)) {
            label = "Scope of Work";
        } else if (/BoqDocument|\/boq/i.test(uri)) {
            label = "BOQ Document";
        } else if (scopeFiles.length) {
            label = "Buyer Specification Document";
        }
        pushLink(label, uri);
    }

    return links.length ? links : null;
}

function parseQuantityNumber(value) {
    if (value == null) {
        return 0;
    }
    const normalized = String(value).replace(/,/g, "").trim();
    const number = Number(normalized);
    if (!Number.isFinite(number) || number < 0) {
        return 0;
    }
    return Math.round(number);
}

function parseMoneyAmount(value) {
    if (value == null) {
        return 0;
    }
    const normalized = String(value).replace(/,/g, "").trim();
    const number = Number(normalized);
    if (!Number.isFinite(number) || number <= 0) {
        return 0;
    }
    return Math.round(number * 100) / 100;
}

/**
 * Way 2: Sum item headers like "Desktop Computer ( 11 pieces )".
 * Also handles split lines: title then "( 11 pieces )" on the next line.
 * Skips "Additional Specification Parameters - … ( N pieces )" duplicates.
 */
function extractQuantityFromItemPieces(text) {
    const lines = String(text || "")
        .split(/\n/)
        .map((line) => line.replace(/\f/g, "").trim());
    let total = 0;
    let matched = 0;

    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (!line || /Additional Specification Parameters/i.test(line)) {
            continue;
        }

        let quantity = 0;
        const sameLine = line.match(TENDER_DETAIL_REGEXES.ITEM_PIECES_LINE);
        if (sameLine?.[1] && !TENDER_DETAIL_REGEXES.ITEM_PIECES_ONLY.test(line)) {
            quantity = parseQuantityNumber(sameLine[1]);
        } else if (TENDER_DETAIL_REGEXES.ITEM_PIECES_ONLY.test(line)) {
            const only = line.match(TENDER_DETAIL_REGEXES.ITEM_PIECES_ONLY);
            const previous = [...lines.slice(0, i)].reverse().find(Boolean) || "";
            if (
                only?.[1] &&
                previous &&
                previous.length >= 8 &&
                !/Additional Specification Parameters/i.test(previous)
            ) {
                quantity = parseQuantityNumber(only[1]);
            }
        } else if (/\(\s*$/.test(line) && i + 1 < lines.length) {
            const next = lines[i + 1].match(/^([\d,]+)\s*(?:pieces?|units?)\s*\)$/i);
            if (next?.[1] && line.length >= 8) {
                quantity = parseQuantityNumber(next[1]);
                i += 1;
            }
        }

        if (quantity <= 0) {
            continue;
        }
        total += quantity;
        matched += 1;
    }

    return matched ? total : 0;
}

/**
 * Way 4: Sum consignee table rows (qty + delivery days).
 * Prefer same-line "S.No … qty days" rows; only if none match, use
 * standalone "qty days" lines (broken multi-line layouts).
 */
function extractQuantityFromConsignees(text) {
    let total = 0;
    let matchedRows = 0;
    const sectionStarts = [...text.matchAll(TENDER_DETAIL_REGEXES.CONSIGNEES_SECTION)]
        .map((match) => match.index)
        .filter((index) => index != null);

    for (let i = 0; i < sectionStarts.length; i += 1) {
        const sectionStart = sectionStarts[i];
        const nextStart = sectionStarts[i + 1] ?? text.length;
        const section = text.slice(sectionStart, Math.min(nextStart, sectionStart + 8000));

        let sectionTotal = 0;
        let sectionRows = 0;

        for (const match of section.matchAll(TENDER_DETAIL_REGEXES.CONSIGNEE_QTY_ROW)) {
            const quantity = parseQuantityNumber(match[1]);
            const deliveryDays = parseQuantityNumber(match[2]);
            if (quantity <= 0 || deliveryDays <= 0 || deliveryDays > 3650) {
                continue;
            }
            sectionTotal += quantity;
            sectionRows += 1;
        }

        if (!sectionRows) {
            for (const match of section.matchAll(TENDER_DETAIL_REGEXES.CONSIGNEE_QTY_DAYS_ONLY)) {
                const quantity = parseQuantityNumber(match[1]);
                const deliveryDays = parseQuantityNumber(match[2]);
                if (quantity <= 0 || deliveryDays <= 0 || deliveryDays > 3650) {
                    continue;
                }
                sectionTotal += quantity;
                sectionRows += 1;
            }
        }

        if (sectionRows) {
            total += sectionTotal;
            matchedRows += sectionRows;
        }
    }

    return matchedRows ? total : 0;
}

/**
 * Way 5: Manpower "Number of Resources to be hired" rows
 * (headers are often column-split across lines in pdftotext).
 */
function extractQuantityFromResources(text) {
    if (
        !TENDER_DETAIL_REGEXES.RESOURCE_HIRE_MARKERS.test(text) &&
        !(/Resources\s+to/i.test(text) && /be\s+hired/i.test(text))
    ) {
        return 0;
    }

    let total = 0;
    let matched = 0;
    for (const match of text.matchAll(TENDER_DETAIL_REGEXES.RESOURCE_QTY_ROW)) {
        const quantity = parseQuantityNumber(match[1]);
        if (quantity <= 0) {
            continue;
        }
        total += quantity;
        matched += 1;
    }

    return matched ? total : 0;
}

/**
 * Way 6: Service/AMC consignee columns — "Number of each Asset for AMC",
 * "Number of Devices", "Quantity of Data Center Assets", etc.
 */
function extractQuantityFromServiceConsignees(text) {
    let total = 0;
    let matchedRows = 0;
    const sectionStarts = [...text.matchAll(TENDER_DETAIL_REGEXES.CONSIGNEES_SECTION)]
        .map((match) => match.index)
        .filter((index) => index != null);

    for (let i = 0; i < sectionStarts.length; i += 1) {
        const sectionStart = sectionStarts[i];
        const nextStart = sectionStarts[i + 1] ?? text.length;
        const section = text.slice(sectionStart, Math.min(nextStart, sectionStart + 8000));
        if (!TENDER_DETAIL_REGEXES.SERVICE_CONSIGNEE_COLUMN.test(section)) {
            continue;
        }

        for (const match of section.matchAll(TENDER_DETAIL_REGEXES.SERVICE_CONSIGNEE_QTY_ROW)) {
            const quantity = parseQuantityNumber(match[1]);
            if (quantity <= 0) {
                continue;
            }
            total += quantity;
            matchedRows += 1;
        }
    }

    return matchedRows ? total : 0;
}

/**
 * Way 7: AMC/service item titles ending with "( N )" (not "pieces"),
 * including split title / "( N )" lines. Gated to AMC-style documents.
 */
function extractQuantityFromServiceItemTitles(text) {
    if (!TENDER_DETAIL_REGEXES.SERVICE_ITEM_DOC_MARKERS.test(text)) {
        return 0;
    }

    const lines = String(text || "")
        .split(/\n/)
        .map((line) => line.replace(/\f/g, "").trim());
    let total = 0;
    let matched = 0;

    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (!line || /Additional Specification Parameters/i.test(line)) {
            continue;
        }

        let quantity = 0;
        let endIndex = i;

        const sameLine = line.match(TENDER_DETAIL_REGEXES.SERVICE_ITEM_PAREN_SAME);
        if (
            sameLine?.[1] &&
            !/pieces?/i.test(line) &&
            line.length >= 12 &&
            !TENDER_DETAIL_REGEXES.SERVICE_ITEM_PAREN_ONLY.test(line)
        ) {
            quantity = parseQuantityNumber(sameLine[1]);
        } else if (TENDER_DETAIL_REGEXES.SERVICE_ITEM_PAREN_ONLY.test(line)) {
            const only = line.match(TENDER_DETAIL_REGEXES.SERVICE_ITEM_PAREN_ONLY);
            const previous = [...lines.slice(0, i)].reverse().find(Boolean) || "";
            if (
                only?.[1] &&
                previous.length >= 12 &&
                !/pieces?/i.test(previous) &&
                !/Additional Specification Parameters/i.test(previous)
            ) {
                quantity = parseQuantityNumber(only[1]);
            }
        } else if (
            TENDER_DETAIL_REGEXES.SERVICE_ITEM_PAREN_OPEN.test(line) &&
            i + 1 < lines.length
        ) {
            const next = lines[i + 1].match(TENDER_DETAIL_REGEXES.SERVICE_ITEM_PAREN_CLOSE);
            if (next?.[1] && line.length >= 12) {
                quantity = parseQuantityNumber(next[1]);
                endIndex = i + 1;
            }
        }

        if (quantity <= 0) {
            continue;
        }

        const following = lines
            .slice(endIndex + 1, endIndex + 8)
            .filter(Boolean)
            .join("\n");
        if (!/Technical Specifications/i.test(following)) {
            continue;
        }

        total += quantity;
        matched += 1;
        i = endIndex;
    }

    return matched ? total : 0;
}

/** Way 8: ATC tables with "13.0 Nos." near a QTY header. */
function extractQuantityFromNosTable(text) {
    const qtyHeaderIndex = text.search(/\bQTY\b/i);
    if (qtyHeaderIndex < 0) {
        return 0;
    }

    const window = text.slice(qtyHeaderIndex, qtyHeaderIndex + 800);
    let total = 0;
    let matched = 0;
    for (const match of window.matchAll(TENDER_DETAIL_REGEXES.ATC_QTY_NOS)) {
        const quantity = parseQuantityNumber(match[1]);
        if (quantity <= 0) {
            continue;
        }
        total += quantity;
        matched += 1;
    }

    return matched ? total : 0;
}

/**
 * Sequential quantity extraction — PROPERTY_REGEXES.quantity first (first hit wins),
 * then complex table/summing strategies. Falls back to 0 when none match.
 */
function extractQuantity(text) {
    const normalized = String(text || "").replace(/\u00a0/g, " ");

    for (const pattern of PROPERTY_REGEXES.quantity || []) {
        const match = normalized.match(pattern);
        const quantity = parseQuantityNumber(match?.[1]);
        if (quantity > 0) {
            return quantity;
        }
    }

    const strategies = [
        extractQuantityFromItemPieces,
        extractQuantityFromConsignees,
        extractQuantityFromResources,
        extractQuantityFromServiceConsignees,
        extractQuantityFromServiceItemTitles,
        extractQuantityFromNosTable,
    ];

    for (const strategy of strategies) {
        const quantity = strategy(normalized);
        if (quantity > 0) {
            return quantity;
        }
    }

    return 0;
}

function firstMoneyInWindow(window, { fromEnd = false } = {}) {
    const matches = [...String(window || "").matchAll(TENDER_DETAIL_REGEXES.EMD_MONEY_NUMBER)];
    const ordered = fromEnd ? matches.reverse() : matches;
    for (const match of ordered) {
        const amount = parseMoneyAmount(match[1]);
        // GeM EMDs are currency amounts; ignore tiny page/serial numbers.
        if (amount >= 100) {
            return amount;
        }
    }
    return 0;
}

function firstMatchingPattern(text, patterns) {
    const source = String(text || "");
    for (const pattern of patterns || []) {
        const match = source.match(pattern);
        if (match) {
            return match;
        }
    }
    return null;
}

/**
 * EMD amount — PROPERTY_REGEXES.emd_amount first (direct captures), then EMD Detail
 * section label-window logic with ordered label regexes.
 */
function extractEmdAmount(text) {
    const normalized = String(text || "")
        .replace(/\u00a0/g, " ")
        .replace(/\f/g, "\n");

    const detailMatch = firstMatchingPattern(normalized, PROPERTY_REGEXES.emd_detail);
    let section = normalized;
    if (detailMatch?.index != null) {
        const start = detailMatch.index + detailMatch[0].length;
        const rest = normalized.slice(start);
        const endMatch = firstMatchingPattern(rest, PROPERTY_REGEXES.emd_section_end);
        const end = endMatch?.index != null ? start + endMatch.index : start + 3000;
        section = normalized.slice(start, end);
    }

    const hasAmountLabel = (PROPERTY_REGEXES.emd_amount_label || []).some((pattern) => {
        const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
        re.lastIndex = 0;
        return re.test(section);
    });
    const requiredNo = (PROPERTY_REGEXES.emd_required_no || []).some((pattern) =>
        pattern.test(section),
    );
    if (requiredNo && !hasAmountLabel) {
        return 0;
    }

    // Direct captures first (ordered list).
    for (const pattern of PROPERTY_REGEXES.emd_amount || []) {
        const match = section.match(pattern) || normalized.match(pattern);
        const amount = parseMoneyAmount(match?.[1]);
        if (amount >= 100) {
            return amount;
        }
        if (amount > 0 && amount < 100) {
            // Tiny amounts are rare; keep looking via label windows.
            continue;
        }
    }

    const amounts = [];
    for (const labelPattern of PROPERTY_REGEXES.emd_amount_label || []) {
        const flags = labelPattern.flags.includes("g")
            ? labelPattern.flags
            : `${labelPattern.flags}g`;
        const globalLabel = new RegExp(labelPattern.source, flags);
        for (const match of section.matchAll(globalLabel)) {
            const labelStart = match.index ?? 0;
            if (
                TENDER_DETAIL_REGEXES.EMD_APPLICABLE_PROSE.test(
                    section.slice(labelStart, labelStart + 80),
                )
            ) {
                continue;
            }
            const after = section.slice(
                labelStart + match[0].length,
                labelStart + match[0].length + 120,
            );
            const before = section.slice(Math.max(0, labelStart - 100), labelStart);
            const amount =
                firstMoneyInWindow(after) || firstMoneyInWindow(before, { fromEnd: true });
            if (amount > 0) {
                amounts.push(amount);
            }
        }
    }

    if (!amounts.length) {
        return 0;
    }

    // Collapse consecutive duplicate hits from overlapping labels.
    const collapsed = [];
    for (const amount of amounts) {
        if (!collapsed.length || collapsed[collapsed.length - 1] !== amount) {
            collapsed.push(amount);
        }
    }

    const unique = new Set(collapsed);
    if (unique.size === 1) {
        return collapsed[0];
    }
    return collapsed.reduce((sum, amount) => sum + amount, 0);
}

/** "24-11-2026 3:32 PM" (GeM card) -> "2026-11-24 15:32:00" (IST wall clock), or null. */
function parseGemCardDateTime(text) {
    const match = String(text || "").match(
        /(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i,
    );
    if (!match) return null;
    let hour = Number(match[4]) % 12;
    if (/pm/i.test(match[6])) hour += 12;
    const pad = (value) => String(value).padStart(2, "0");
    return `${match[3]}-${pad(match[2])}-${pad(match[1])} ${pad(hour)}:${match[5]}:00`;
}

/** Start / End Date lines of a GeM result card. */
function parseGemCardDates(cardText) {
    const text = String(cardText || "");
    return {
        start: parseGemCardDateTime(text.match(/Start\s*Date\s*:\s*([^\n]+)/i)?.[1]),
        end: parseGemCardDateTime(text.match(/End\s*Date\s*:\s*([^\n]+)/i)?.[1]),
    };
}

/** GeM list card that shows Bid No → RA No (reverse auction listing). */
function isReverseAuctionCard(cardText) {
    const text = String(cardText || "");
    if (TENDER_DETAIL_REGEXES.RA_CARD_NO.test(text)) {
        return true;
    }
    // Bid + RA number on the same card (arrow separator optional).
    return (
        TENDER_DETAIL_REGEXES.BID_CARD_NO.test(text) &&
        /GEM\/\d{4}\/R\//i.test(text)
    );
}

/**
 * First consignee address from the Consignees/Reporting Officer table.
 * Typical GeM layout: Address column starts with "PINCODE,rest of address" and may wrap.
 * Redacted rows look like "***********CITY".
 */
function extractLocation(text) {
    const source = String(text || "");
    const section = source.match(/Consignees?\/Reporting Officer[\s\S]{0,2500}/i);
    if (!section) return null;
    const block = section[0];

    const pinMatch = block.match(/(\d{6}),\s*([A-Za-z0-9*./+\-][^\n]{2,160})/);
    if (pinMatch) {
        const pin = pinMatch[1];
        const parts = [pin, pinMatch[2].trim()];
        const after = block.slice(pinMatch.index + pinMatch[0].length);
        for (const rawLine of after.split(/\n/).slice(0, 4)) {
            let line = String(rawLine || "").trim();
            if (!line) continue;
            if (
                /^(Buyer|Additional|Terms|ATC|VPN|Document|ePBG|EMD|Bid\s+Specific|तकनीक|े\s*ता)/i.test(
                    line,
                )
            ) {
                break;
            }
            if (/^\d+$|^N\/A$|^Lumpsum$|^Based$/i.test(line)) break;
            line = line
                .replace(/\s{2,}(?:\d+(?:\s+\d+)?|Project\s*\/?|Number of|Lumpsum|Based|Days?)\s*$/i, "")
                .replace(/\s{2,}/g, " ")
                .trim();
            if (line.length < 3) continue;
            // Skip lone consignee-name lines (short, no street-like tokens).
            if (
                !/\d|[,/]|Road|Rd\b|Block|Complex|Street|Lane|Floor|Opp|Near|Society|Institute|Office|City|State|Colony|Nagar|Sector/i.test(
                    line,
                ) &&
                line.split(/\s+/).length <= 3 &&
                !/\d{6}/.test(line)
            ) {
                continue;
            }
            // Drop leading serial "1 Name" fragments from the left column bleed.
            line = line.replace(/^\d+\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s+/, "").trim();
            if (line.length >= 3) parts.push(line);
        }
        const cleaned = parts
            .join(", ")
            .replace(/\s{2,}/g, " ")
            .replace(/,\s*,+/g, ",")
            .replace(/^,\s*|,\s*$/g, "")
            .trim();
        if (cleaned) return cleaned.slice(0, 512);
    }

    const redacted = block.match(/\*{3,}([A-Za-z][A-Za-z .\-']{1,60})/);
    if (redacted) {
        const place = redacted[1].replace(/\s+/g, " ").trim();
        if (place) return place.slice(0, 512);
    }
    return null;
}

const extractTenderDetails = (text, buffer) => {
    const end_date_time = firstCaptureFromRegexList(
        text,
        PROPERTY_REGEXES.end_date_time,
    );
    const start_date_time = firstCaptureFromRegexList(
        text,
        PROPERTY_REGEXES.start_date_time,
    );

    return {
        start_date_time,
        end_date_time,
        ministry: valueAfterLabel(text, "Ministry/State Name"),
        department: valueAfterLabel(text, "Department Name"),
        organization: valueAfterLabel(text, "Organisation Name"),
        office: valueAfterLabel(text, "Office Name"),
        ...extractBuyerContactFields(text),
        required_minimum_average_turnover: firstCaptureFromRegexList(
            text,
            PROPERTY_REGEXES.required_minimum_average_turnover,
        ),
        required_past_experice_years: firstCaptureFromRegexList(
            text,
            PROPERTY_REGEXES.required_past_experice_years,
        ),
        mse_experience_relaxation: parseYesNoFlag(
            firstCaptureFromRegexList(text, PROPERTY_REGEXES.mse_experience_relaxation, {
                pick: "last",
            }),
        ),
        mse_turnover_relaxation: parseYesNoFlag(
            firstCaptureFromRegexList(text, PROPERTY_REGEXES.mse_turnover_relaxation, {
                pick: "last",
            }),
        ),
        asked_documents: extractDocumentsRequired(text),
        specification_links: extractSpecificationLinks({ buffer, pdfText: text }),
        quantity: extractQuantity(text),
        emd_amount: extractEmdAmount(text),
        location: extractLocation(text),
    };
};

function sameDateTime(left, right) {
    return toDbDateTime(left) === toDbDateTime(right);
}

function normalizeScanText(value) {
    if (value == null) {
        return "";
    }
    return String(value).trim();
}

function sameScanText(left, right) {
    return normalizeScanText(left) === normalizeScanText(right);
}

/** DB stores TINYINT(1); scan produces true/false/null. */
function normalizeScanFlag(value) {
    if (value === true || value === 1 || value === "1") return 1;
    if (value === false || value === 0 || value === "0") return 0;
    return null;
}

function sameScanFlag(left, right) {
    return normalizeScanFlag(left) === normalizeScanFlag(right);
}

function sameScanNumber(left, right) {
    const leftNumber = Number(left || 0);
    const rightNumber = Number(right || 0);
    const safeLeft = Number.isFinite(leftNumber) ? leftNumber : 0;
    const safeRight = Number.isFinite(rightNumber) ? rightNumber : 0;
    return safeLeft === safeRight;
}

function normalizeSpecificationLinks(value, { keepMedia = false } = {}) {
    if (value == null || value === "") {
        return [];
    }
    if (Array.isArray(value)) {
        return value
            .filter((item) => item && item.url)
            .map((item) => {
                const link = {
                    url: String(item.url).trim(),
                    label: item.label != null ? String(item.label).trim() : "",
                };
                if (keepMedia) {
                    const mediaId = Number(item.media_id);
                    if (mediaId >= 1) {
                        link.media_id = mediaId;
                    }
                }
                return link;
            })
            .sort((left, right) => left.url.localeCompare(right.url));
    }
    if (typeof value === "string") {
        try {
            return normalizeSpecificationLinks(JSON.parse(value), { keepMedia });
        } catch {
            return [];
        }
    }
    return [];
}

function collectSpecificationMediaIds(value) {
    return normalizeSpecificationLinks(value, { keepMedia: true })
        .map((item) => Number(item.media_id))
        .filter((id) => id >= 1)
        .sort((a, b) => a - b);
}

function sameCachedMediaState(existingTender, nextDetails) {
    const existingBid = Number(existingTender?.document_media_id) || 0;
    const nextBid = Number(nextDetails?.document_media_id) || 0;
    if (existingBid !== nextBid) {
        return false;
    }
    const left = collectSpecificationMediaIds(existingTender?.specification_links).join(",");
    const right = collectSpecificationMediaIds(nextDetails?.specification_links).join(",");
    return left === right;
}

function sameSpecificationLinks(left, right) {
    return (
        JSON.stringify(normalizeSpecificationLinks(left)) ===
        JSON.stringify(normalizeSpecificationLinks(right))
    );
}

function hasSpecificationLinks(value) {
    return normalizeSpecificationLinks(value).length > 0;
}

const SCAN_DETAIL_FIELDS = [
    "document",
    "start_date_time",
    "end_date_time",
    "ministry",
    "department",
    "organization",
    "office",
    "location",
    "hod_email",
    "buyer_email",
    "buyer_phone",
    "buyer_name",
    "required_minimum_average_turnover",
    "required_past_experice_years",
    "mse_experience_relaxation",
    "mse_turnover_relaxation",
    "asked_documents",
    "specification_links",
    "quantity",
    "emd_amount",
];

function preferPositiveNumber(nextValue, existingValue) {
    const nextNumber = Number(nextValue || 0);
    const existingNumber = Number(existingValue || 0);
    if (Number.isFinite(nextNumber) && nextNumber > 0) {
        return nextNumber;
    }
    if (Number.isFinite(existingNumber) && existingNumber > 0) {
        return existingNumber;
    }
    return 0;
}

function preferScanText(nextValue, existingValue) {
    const next = normalizeScanText(nextValue);
    if (next) return next;
    const existing = normalizeScanText(existingValue);
    return existing || null;
}

function buildScanDetailsForUpsert({
    document,
    document_media_id = null,
    gemTenderDetails,
    existingTender = null,
}) {
    const nextSpecificationLinks = hasSpecificationLinks(gemTenderDetails.specification_links)
        ? gemTenderDetails.specification_links
        : existingTender
          ? normalizeSpecificationLinks(existingTender.specification_links, {
                keepMedia: true,
            })
          : gemTenderDetails.specification_links;

    const documentMediaId =
        document_media_id != null && Number(document_media_id) >= 1
            ? Number(document_media_id)
            : existingTender?.document_media_id != null &&
                Number(existingTender.document_media_id) >= 1
              ? Number(existingTender.document_media_id)
              : null;

    return {
        document: document || existingTender?.document || null,
        document_media_id: documentMediaId,
        start_date_time: gemTenderDetails.start_date_time,
        end_date_time: gemTenderDetails.end_date_time,
        ministry: gemTenderDetails.ministry,
        department: gemTenderDetails.department,
        organization: gemTenderDetails.organization,
        office: gemTenderDetails.office,
        location: preferScanText(gemTenderDetails.location, existingTender?.location),
        hod_email: preferScanText(gemTenderDetails.hod_email, existingTender?.hod_email),
        buyer_email: preferScanText(gemTenderDetails.buyer_email, existingTender?.buyer_email),
        buyer_phone: preferScanText(gemTenderDetails.buyer_phone, existingTender?.buyer_phone),
        buyer_name: preferScanText(gemTenderDetails.buyer_name, existingTender?.buyer_name),
        required_minimum_average_turnover:
            gemTenderDetails.required_minimum_average_turnover,
        required_past_experice_years: gemTenderDetails.required_past_experice_years,
        mse_experience_relaxation: normalizeScanFlag(gemTenderDetails.mse_experience_relaxation),
        mse_turnover_relaxation: normalizeScanFlag(gemTenderDetails.mse_turnover_relaxation),
        asked_documents: gemTenderDetails.asked_documents,
        specification_links: nextSpecificationLinks,
        quantity: preferPositiveNumber(
            gemTenderDetails.quantity,
            existingTender?.quantity,
        ),
        emd_amount: preferPositiveNumber(
            gemTenderDetails.emd_amount,
            existingTender?.emd_amount,
        ),
    };
}

function scanDetailsDiffer(existingTender, nextDetails) {
    for (const field of SCAN_DETAIL_FIELDS) {
        const existingValue = existingTender?.[field];
        const nextValue = nextDetails?.[field];

        if (field === "start_date_time" || field === "end_date_time") {
            if (!sameDateTime(existingValue, nextValue)) {
                return true;
            }
            continue;
        }

        if (field === "mse_experience_relaxation" || field === "mse_turnover_relaxation") {
            if (!sameScanFlag(existingValue, nextValue)) {
                return true;
            }
            continue;
        }

        if (field === "quantity" || field === "emd_amount") {
            if (!sameScanNumber(existingValue, nextValue)) {
                return true;
            }
            continue;
        }

        if (field === "specification_links") {
            if (!sameSpecificationLinks(existingValue, nextValue)) {
                return true;
            }
            continue;
        }

        if (!sameScanText(existingValue, nextValue)) {
            return true;
        }
    }

    return false;
}

/**
 * Fill missing extracted_text from cached bid/SOW MEDIA (no GEM re-download).
 * Runs first-time phrase check only when in_scope_phrases_json is still null.
 * Returns { filled, in_scope_phrase, out_of_scope_reason } or null if nothing to do.
 */
function resolveCategoryKeywordMatch({
    extractedText,
    quantity = null,
    categoryPhraseCatalog = null,
}) {
    // Category is assigned only from a keyword-percentage win, never from a keyword/scan default.
    const none = { categoryId: null, matches: [], matchedPhrases: [], phrase: null, percent: null };
    if (!Array.isArray(categoryPhraseCatalog)) return none;
    const matches = pickTopCategoriesByKeywords({
        pdfText: extractedText,
        categories: categoryPhraseCatalog,
        quantity,
        // The minimum % is a setting; the scan runner stores it on the catalog array.
        minPercent: categoryPhraseCatalog.min_percent,
        // Only the best-matching category is assigned.
        limit: 1,
    });
    if (!matches.length) return none;
    const [best] = matches;
    // matches[].matchedPhrases keeps the name the rest of the pipeline stores (they are keywords now).
    for (const match of matches) match.matchedPhrases = match.matchedKeywords;
    return {
        categoryId: best.categoryId,
        matches,
        matchedPhrases: best.matchedKeywords,
        phrase: best.matchedKeywords[0] || null,
        percent: best.percent,
        keywordCount: best.keywordCount,
    };
}

async function persistAssignedCategoriesFromMatch({ tenderRowId, match }) {
    const matches = Array.isArray(match?.matches) ? match.matches : [];
    await replaceGemTenderAssignedCategories({
        gem_tender_id: tenderRowId,
        categories: matches.map((row, index) => ({
            tender_category_id: row.categoryId,
            rank_order: index + 1,
            hit_count: row.hitCount || 0,
            matched_phrases: row.matchedPhrases || [],
        })),
    });
}

function typeFlagsFromMatch(match, categoryPhraseCatalog) {
    const matches = Array.isArray(match?.matches) ? match.matches : [];
    const kinds = matches.map((row) => {
        if (row.kind) return row.kind;
        const catalogRow = Array.isArray(categoryPhraseCatalog)
            ? categoryPhraseCatalog.find((item) => Number(item.id) === Number(row.categoryId))
            : null;
        return catalogRow?.kind || null;
    });
    return gemTenderTypeFlagsFromCategoryKinds(kinds);
}

function assignedCategoryNamesFromMatch(match, categoryPhraseCatalog) {
    const matches = Array.isArray(match?.matches) ? match.matches : [];
    return matches
        .map((row) => {
            const catalogRow = Array.isArray(categoryPhraseCatalog)
                ? categoryPhraseCatalog.find((item) => Number(item.id) === Number(row.categoryId))
                : null;
            return catalogRow?.name || (row.categoryId ? `Category #${row.categoryId}` : "");
        })
        .filter(Boolean);
}

async function backfillExtractedTextFromCachedMedia({
    tenderRow,
    categoryPhraseCatalog = null,
    scanUserId = null,
}) {
    if (!tenderRow?.id) return null;
    if (String(tenderRow.extracted_text || "").trim()) return null;

    const bidPath = await mediaPdfPathIfPresent(tenderRow.document_media_id);
    const specLinks = normalizeSpecificationLinks(tenderRow.specification_links, {
        keepMedia: true,
    });
    const hasSpecMedia = specLinks.some((item) => Number(item.media_id) >= 1);
    if (!bidPath && !hasSpecMedia) {
        return null;
    }

    const combined = await buildCombinedExtractedText({
        bidFilePath: bidPath,
        specificationLinks: specLinks,
    });
    const extractedText = String(combined || "").trim() || null;
    if (!extractedText) {
        logger.info(
            `Backfill found no text for ${tenderRow.tender_id || tenderRow.id} (empty extraction)`,
        );
        return null;
    }

    const phrasesNeverChecked =
        tenderRow.in_scope_phrases_json == null ||
        String(tenderRow.in_scope_phrases_json).trim() === "";
    const scopeChecked = phrasesNeverChecked && !!scanUserId;
    const match = scopeChecked
        ? resolveCategoryKeywordMatch({
              extractedText,
              quantity: tenderRow.quantity,
              categoryPhraseCatalog,
          })
        : { categoryId: null, matches: [], matchedPhrases: [], phrase: null };
    const phrase = match.phrase;
    const matchedPhrases = match.matchedPhrases;

    await updateGemTenderExtractedScopeById({
        id: tenderRow.id,
        extracted_text: extractedText,
        ...(scopeChecked
            ? {
                  in_scope_phrase: phrase,
                  in_scope_phrases_json: matchedPhrases.length
                      ? JSON.stringify(matchedPhrases)
                      : "[]",
                  tender_category_id: match.categoryId,
              }
            : {}),
    });

    if (scopeChecked) {
        await persistAssignedCategoriesFromMatch({
            tenderRowId: tenderRow.id,
            match,
        });
    }

    if (scopeChecked && match.matches?.length && gemTenderTypeIsUnset(tenderRow)) {
        await updateGemTenderById({
            id: tenderRow.id,
            ...typeFlagsFromMatch(match, categoryPhraseCatalog),
        });
    }

    logger.info(
        `Backfilled extracted text for ${tenderRow.tender_id || tenderRow.id}` +
            (scopeChecked
                ? phrase
                    ? ` (in scope: "${phrase}"` +
                      (match.categoryId ? `, category #${match.categoryId}` : "") +
                      ")"
                    : " (no in scope phrase)"
                : ""),
    );

    const result = { filled: true, in_scope_phrase: phrase || null };
    if (scopeChecked && !phrase) {
        const marked = await markTenderOutOfScopeFromScan({
            tenderRowId: tenderRow.id,
            userId: scanUserId,
        });
        if (marked) {
            result.out_of_scope_reason = NO_IN_SCOPE_PHRASE_REASON;
        }
    }
    return result;
}

export const processTender = async ({
    tenderFile,
    category_group_id = null,
    tender_category_id = null,
    tender_id,
    document = null,
    buffer = null,
    cookieHeader = "",
    userAgent = "",
    existingTender = null,
    report = null,
    categoryPhraseCatalog = null,
    vendorsByCategory = null,
    scanUserId = null,
}) => {
    let bidPromoted = false;
    try {
        const pdfBuffer = buffer || (await readFile(tenderFile));
        // Structured fields come from digital bid text only (avoid OCR noise).
        let bidDigitalText = "";
        try {
            bidDigitalText = await readPdfDigitalText(tenderFile);
        } catch (error) {
            logger.error(`Bid digital text failed for ${tender_id}: ${error}`);
        }
        const gemTenderDetails = extractTenderDetails(bidDigitalText, pdfBuffer);
        const resolvedCategoryGroupId =
            category_group_id != null && Number(category_group_id) >= 1
                ? Number(category_group_id)
                : null;

        // After pdftotext, promote the same download into MEDIA (avoid rewrite + delete).
        const bidMedia = await ensureBidDocumentMedia({
            buffer: pdfBuffer,
            tenderFile,
            tenderId: tender_id,
            existingMediaId: existingTender?.document_media_id,
        });
        const document_media_id = bidMedia?.mediaId ?? null;
        bidPromoted = !!bidMedia?.promoted;

        const existingSpecLinks = normalizeSpecificationLinks(
            existingTender?.specification_links,
            { keepMedia: true },
        );
        const baseSpecLinks = hasSpecificationLinks(gemTenderDetails.specification_links)
            ? normalizeSpecificationLinks(gemTenderDetails.specification_links)
            : existingSpecLinks;

        gemTenderDetails.specification_links =
            (await enrichSpecificationLinksWithMedia({
                specificationLinks: baseSpecLinks,
                existingLinks: existingSpecLinks,
                cookieHeader,
                userAgent,
                tenderId: tender_id,
            })) || null;

        const bidPathForExtract =
            (await mediaPdfPathIfPresent(document_media_id)) || tenderFile;
        const combinedExtractedText = await buildCombinedExtractedText({
            bidFilePath: bidPathForExtract,
            specificationLinks: normalizeSpecificationLinks(
                gemTenderDetails.specification_links,
                { keepMedia: true },
            ),
        });
        const extractedText = String(combinedExtractedText || "").trim() || null;

        // category_group_id is set only on insert; tender_category_id only from phrase win (never keyword default).
        // Neither is overwritten on re-scan.
        if (!existingTender) {
            // New tenders only: bid + SOW text must match at least one active category's phrases.
            // Empty combined text skips the check. A failure after insert never undoes it.
            const scopeChecked = !!scanUserId && !!extractedText;
            const match = scopeChecked
                ? resolveCategoryKeywordMatch({
                      extractedText,
                      quantity: gemTenderDetails.quantity,
                      categoryPhraseCatalog,
                  })
                : {
                      categoryId: null,
                      matches: [],
                      matchedPhrases: [],
                      phrase: null,
                  };
            const matchedPhrases = match.matchedPhrases;
            const phrase = match.phrase;
            const assignedCategoryId = match.categoryId;
            const assignedTypeFlags = typeFlagsFromMatch(match, categoryPhraseCatalog);
            const assignedCategoryNames = assignedCategoryNamesFromMatch(
                match,
                categoryPhraseCatalog,
            );

            const tenderRowId = await createGemTender({
                ...gemTenderDetails,
                category_group_id: resolvedCategoryGroupId,
                tender_category_id: assignedCategoryId,
                tender_id,
                document,
                document_media_id,
                in_scope_phrase: phrase,
                in_scope_phrases_json: matchedPhrases.length
                    ? JSON.stringify(matchedPhrases)
                    : scopeChecked
                      ? "[]"
                      : null,
                extracted_text: extractedText,
                is_product: assignedTypeFlags.is_product,
                is_service: assignedTypeFlags.is_service,
            });

            if (!tenderRowId) {
                if (report) report.error = "Database insert failed";
                return false;
            }

            await persistAssignedCategoriesFromMatch({
                tenderRowId,
                match,
            });

            logger.info(`Stored tender details: ${tender_id}`);

            if (scanUserId) {
                const categoryNote = assignedCategoryNames.length
                    ? `category ${assignedCategoryNames[0]}` +
                      (matchedPhrases.length
                          ? ` (${match.percent}% keyword match: ${matchedPhrases.join(", ")})`
                          : "")
                    : "no category matched";
                await createGemTenderActivity({
                    gem_tender_id: tenderRowId,
                    user_id: scanUserId,
                    activity: `Added by GeM scan, ${categoryNote}`,
                });
            }

            if (report) {
                report.tender_category_id = assignedCategoryId;
                report.tender_category_names = assignedCategoryNames;
                report.match_percent = match.percent ?? null;
                report.match_keyword_total = match.keywordCount ?? null;
                report.matched_phrases = matchedPhrases;
                if (assignedCategoryNames.length) {
                    report.tender_category_name = assignedCategoryNames[0];
                }
            }

            if (scopeChecked) {
                if (phrase) {
                    if (report) report.in_scope_phrase = phrase;
                    logger.info(
                        `In scope (phrase "${phrase}"` +
                            (assignedCategoryId ? `, category #${assignedCategoryId}` : "") +
                            `): ${tender_id}`,
                    );
                } else {
                    const marked = await markTenderOutOfScopeFromScan({
                        tenderRowId,
                        userId: scanUserId,
                    });
                    if (report) {
                        if (marked) {
                            report.out_of_scope_reason = NO_IN_SCOPE_PHRASE_REASON;
                        } else {
                            report.warning = "No in scope phrase matched but the tender could not be marked out of scope";
                        }
                    }
                    if (marked) {
                        logger.info(`Marked out of scope (no in scope phrase found): ${tender_id}`);
                    }
                }
            }
            return true;
        }

        const nextDetails = buildScanDetailsForUpsert({
            document,
            document_media_id,
            gemTenderDetails,
            existingTender,
        });
        const extractedChanged =
            extractedText != null &&
            String(existingTender?.extracted_text || "").trim() !== extractedText;

        const detailsChanged = scanDetailsDiffer(existingTender, nextDetails);
        const mediaChanged = !sameCachedMediaState(existingTender, nextDetails);
        if (!detailsChanged && !mediaChanged && !extractedChanged) {
            logger.info(`Tender unchanged, skipping update: ${tender_id}`);
            return false;
        }

        await updateGemTenderScanDetailsById({
            id: existingTender.id,
            ...nextDetails,
            extracted_text: extractedText ?? existingTender?.extracted_text ?? null,
        });
        logger.info(`Updated tender scan details: ${tender_id}`);
        return true;
    } catch (error) {
        logger.error(`Failed to process tender ${tender_id}: ${error}`);
        if (report) report.error = `Processing failed: ${error?.message || error}`;
        return false;
    } finally {
        // Promoted download already lives under DIRECTORY_MEDIA; only clean leftover temp.
        if (!bidPromoted) {
            await removeLocalTenderPdf(tenderFile, tender_id);
        }
    }
};

const SCAN_DETAIL_LIMITS = {
    inserted: 150,
    failed: 150,
    existing: 50,
    ra: 30,
    in_scope: 150,
    out_of_scope: 150,
    skipped: 150,
};

export const GEM_SCAN_ITEM_OUTCOMES = {
    INSERTED: "inserted",
    PARTIAL: "partial",
    NO_RESULTS: "no_results",
    NO_CATEGORY_MATCH: "no_category_match",
    SKIPPED_ONLY: "skipped_only",
    FAILED: "failed",
    STOPPED: "stopped",
};

function scanItemType(searchKeyword, searchMode) {
    if (GEM_BID_NUMBER.test(searchKeyword) || GEM_RA_NUMBER.test(searchKeyword)) {
        return "tender_number";
    }
    return searchMode === GEM_SEARCH_MODES.ALL_BIDS ? "keyword" : "category";
}

function createScanResult(searchKeyword, searchMode) {
    return {
        keyword: searchKeyword,
        item_type: scanItemType(searchKeyword, searchMode),
        search_mode: searchMode,
        outcome: GEM_SCAN_ITEM_OUTCOMES.NO_RESULTS,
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
        in_scope: 0,
        out_of_scope: 0,
        vendors_assigned: 0,
        category_counts: {},
        phrase_counts: {},
        stopped: false,
        error: null,
        tenders: { inserted: [], failed: [], existing: [], ra: [], in_scope: [], out_of_scope: [], skipped: [] },
        skipped_other: 0,
        current: null,
        rows: [],
    };
}

function bumpCategoryCount(result, categoryName) {
    const key = String(categoryName || "").trim() || "Uncategorized";
    result.category_counts[key] = (result.category_counts[key] || 0) + 1;
}

function bumpPhraseCounts(result, categoryName, phrases) {
    const category = String(categoryName || "").trim() || "Uncategorized";
    for (const phrase of phrases || []) {
        const text = String(phrase || "").trim();
        if (!text) continue;
        const bucket = (result.phrase_counts[category] ||= {});
        bucket[text] = (bucket[text] || 0) + 1;
    }
}

// Live progress: the runner registers a callback per result so History can show the scan as it runs.
const scanProgressHooks = new WeakMap();

export function setScanProgressHook(result, onProgress) {
    if (typeof onProgress === "function") scanProgressHooks.set(result, onProgress);
}

function emitScanProgress(result) {
    const hook = scanProgressHooks.get(result);
    if (!hook) return;
    try {
        hook(result);
    } catch (error) {
        logger.error(`Scan progress hook failed: ${error}`);
    }
}

/** What the scan is doing right now (shown live in History). */
function markScanCurrent(result, step, tenderId = null) {
    result.current = {
        step,
        tender_id: tenderId || null,
        page: result.pages_scanned || 0,
        expected_pages: result.expected_pages || 0,
        at: new Date().toISOString(),
    };
    emitScanProgress(result);
}

const SCAN_ROWS_LIMIT = 4000;

/** One table row per bid (grouped by results page in History). Scope notes join the bid's own row. */
function addScanRow(result, kind, entry) {
    const tenderId = entry?.tender_id || null;
    if (kind === "in_scope" || kind === "out_of_scope") {
        for (let i = result.rows.length - 1; i >= 0 && i >= result.rows.length - 5; i--) {
            const row = result.rows[i];
            if (row.tender_id === tenderId) {
                row.scope = kind;
                row.scope_note = entry.phrase || entry.reason || null;
                return;
            }
        }
        return;
    }
    if (result.rows.length >= SCAN_ROWS_LIMIT) return;
    result.rows.push({
        page: result.pages_scanned || 0,
        tender_id: tenderId,
        kind,
        category: kind === "inserted" ? entry?.category || null : undefined,
        percent: kind === "inserted" && entry?.percent != null ? entry.percent : undefined,
        hits: kind === "inserted" && entry?.hits ? entry.hits : undefined,
        total: kind === "inserted" && entry?.total ? entry.total : undefined,
        note:
            kind === "ra"
                ? entry?.bid
                    ? `Reverse auction (bid ${entry.bid})`
                    : "Reverse auction"
                : entry?.error || entry?.reason || null,
    });
}

function recordScanTender(result, kind, entry) {
    const list = result.tenders[kind];
    if (list.length < SCAN_DETAIL_LIMITS[kind]) {
        list.push(entry);
    }
    if (kind === "skipped") result.skipped_other += 1;
    addScanRow(result, kind, entry);
    emitScanProgress(result);
}

function finalizeScanResult(result) {
    if (result.error) {
        result.outcome =
            result.inserted > 0 ? GEM_SCAN_ITEM_OUTCOMES.PARTIAL : GEM_SCAN_ITEM_OUTCOMES.FAILED;
    } else if (result.stopped) {
        // Stopped by the user: keep whatever was added so far.
        result.outcome = GEM_SCAN_ITEM_OUTCOMES.STOPPED;
    } else if (result.outcome === GEM_SCAN_ITEM_OUTCOMES.NO_CATEGORY_MATCH) {
        // keep
    } else if (result.inserted > 0 && result.failed > 0) {
        result.outcome = GEM_SCAN_ITEM_OUTCOMES.PARTIAL;
    } else if (result.inserted > 0) {
        result.outcome = GEM_SCAN_ITEM_OUTCOMES.INSERTED;
    } else if (result.failed > 0) {
        result.outcome = GEM_SCAN_ITEM_OUTCOMES.FAILED;
        result.error = `${result.failed} tender(s) failed to download or save`;
    } else if (result.skipped_existing > 0 || result.skipped_ra > 0) {
        result.outcome = GEM_SCAN_ITEM_OUTCOMES.SKIPPED_ONLY;
    } else {
        result.outcome = GEM_SCAN_ITEM_OUTCOMES.NO_RESULTS;
    }
    return result;
}

/**
 * Searches GeM for one keyword / category / bid number and inserts new tenders.
 * Never throws: failures are reported on the returned result.
 * first_result_only: stop after the first non-RA tender (Add tender by number).
 */
export const searchTendersByKeyword = async (
    driver,
    {
        keyword,
        exact_search = false,
        category_group_id = null,
        tender_category_id = null,
        search_mode = GEM_SEARCH_MODES.ADVANCE_SEARCH,
        first_result_only = false,
        categoryPhraseCatalog = null,
        vendorsByCategory = null,
        scanUserId = null,
        shouldStop = null,
        onProgress = null,
    },
) => {
    const searchKeyword = String(keyword || "").trim();
    const result = createScanResult(searchKeyword, search_mode);
    setScanProgressHook(result, onProgress);
    const resolvedCategoryGroupId =
        category_group_id != null && Number(category_group_id) >= 1
            ? Number(category_group_id)
            : null;
    if (!searchKeyword) {
        logger.info("No keyword configured, skipping search.");
        return finalizeScanResult(result);
    }

    if (GEM_RA_NUMBER.test(searchKeyword)) {
        logger.info(`Skipping RA number keyword (not scanning/downloading): ${searchKeyword}`);
        result.skipped_ra = 1;
        recordScanTender(result, "ra", { tender_id: searchKeyword });
        return finalizeScanResult(result);
    }

    try {
        await ensureTenderStorage();

        const knownTenderIds = await getAllGemTenderIds();
        const missingTextByTenderId = new Map();
        for (const row of await getGemTendersMissingExtractedText()) {
            const key = String(row?.tender_id || "").trim();
            if (key) missingTextByTenderId.set(key, row);
        }
        logger.info(
            `Scan skip cache loaded: ${knownTenderIds.size} existing tender id(s)` +
                (missingTextByTenderId.size
                    ? `, ${missingTextByTenderId.size} missing extracted text`
                    : ""),
        );

        let page;

        if (GEM_BID_NUMBER.test(searchKeyword)) {
            page = new GemPage(driver, GEM_URL);
            await page.open();
            logger.info(`Advance-search by Bid number: ${searchKeyword}`);
            await page.setBidNumber(searchKeyword);
        } else if (search_mode === GEM_SEARCH_MODES.ALL_BIDS) {
            page = new GemAllBidsPage(driver, GEM_URL);
            await page.open();
            await page.selectSearchType(!!exact_search);
            await page.setKeyword(searchKeyword);
            logger.info(
                `All-bids keyword search: ${searchKeyword} (${exact_search ? "Exact Search" : "Contains"})`,
            );
        } else {
            page = new GemPage(driver, GEM_URL);
            await page.open();
            await page.clearBidNumber();
            const categoryMatch = await page.selectCategoryByKeyword(
                searchKeyword,
                !!exact_search,
            );
            if (!categoryMatch?.ok) {
                logger.info(
                    `No GeM category match for keyword: ${searchKeyword}` +
                        (exact_search ? " (exact)" : ""),
                );
                result.outcome = GEM_SCAN_ITEM_OUTCOMES.NO_CATEGORY_MATCH;
                return finalizeScanResult(result);
            }

            result.matched_category = categoryMatch.text || null;
            logger.info(
                `Advance-search category selected for keyword "${searchKeyword}": ${categoryMatch.text}`,
            );
        }

        await crawlSearchResultPages({
            driver,
            page,
            result,
            label: searchKeyword,
            first_result_only,
            shouldStop,
            knownTenderIds,
            missingTextByTenderId,
            categoryPhraseCatalog,
            vendorsByCategory,
            scanUserId,
            category_group_id: resolvedCategoryGroupId,
            // Category comes only from phrase scoring inside processTender — never keyword default.
            tender_category_id: null,
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`Scan failed for "${searchKeyword}": ${message}`);
        result.error = message.slice(0, 1000);
    }

    return finalizeScanResult(result);
};

/**
 * Advance-search by Bid End Date (From)/(To); insert every new tender in the results.
 */
const SCAN_RESTART_LIMIT = 2;
const SCAN_RESTART_WAIT_MS = 10 * 60 * 1000;

export const searchTendersByDateRange = async (
    driver,
    {
        start,
        end,
        categoryPhraseCatalog = null,
        vendorsByCategory = null,
        scanUserId = null,
        shouldStop = null,
        onProgress = null,
    },
) => {
    const startKey = String(start || "").trim();
    const endKey = String(end || "").trim();
    const label = `dates ${startKey} → ${endKey}`;
    const result = createScanResult(label, GEM_SEARCH_MODES.ADVANCE_SEARCH);
    result.item_type = "date_range";
    setScanProgressHook(result, onProgress);

    if (!startKey || !endKey) {
        result.error = "Start and end dates are required";
        return finalizeScanResult(result);
    }

    const startDisplay = toGemDisplayDate(startKey);
    const endDisplay = toGemDisplayDate(endKey);
    if (!startDisplay || !endDisplay) {
        result.error = "Invalid start/end dates";
        return finalizeScanResult(result);
    }

    try {
        await ensureTenderStorage();

        const knownTenderIds = await getAllGemTenderIds();
        const missingTextByTenderId = new Map();
        for (const row of await getGemTendersMissingExtractedText()) {
            const key = String(row?.tender_id || "").trim();
            if (key) missingTextByTenderId.set(key, row);
        }
        logger.info(
            `Date-range scan skip cache: ${knownTenderIds.size} existing` +
                (missingTextByTenderId.size
                    ? `, ${missingTextByTenderId.size} missing text`
                    : ""),
        );

        const page = new GemPage(driver, GEM_URL);
        const openAndSearch = async () => {
            await page.open();
            const prepared = await page.prepareDateRangeSearch({ startDisplay, endDisplay });
            if (!prepared?.start?.ok || !prepared?.end?.ok) {
                const describe = (side, side_result) => {
                    if (side_result?.ok) return null;
                    const parts = [`${side}:${side_result?.reason || "failed"}`];
                    if (side_result?.selector) parts.push(`selector=${side_result.selector}`);
                    if (side_result?.wanted) parts.push(`wanted=${side_result.wanted}`);
                    if (side_result?.got !== undefined) parts.push(`got=${JSON.stringify(side_result.got)}`);
                    return parts.join(" ");
                };
                const reason = [describe("from", prepared?.start), describe("to", prepared?.end)]
                    .filter(Boolean)
                    .join(", ");
                throw new Error(`Could not set GeM bid end dates (${reason})`);
            }
            logger.info(`Advance-search date range: start=${startDisplay} end=${endDisplay}`);
        };

        // If GeM stops answering (pager dead, connections reset), wait and restart the search from the
        // page it was on instead of ending the run. Tenders already added are skipped without any request.
        for (let restart = 0; ; restart++) {
            try {
                await openAndSearch();
                await crawlSearchResultPages({
                    driver,
                    page,
                    result,
                    label,
                    first_result_only: false,
                    shouldStop,
                    knownTenderIds,
                    missingTextByTenderId,
                    categoryPhraseCatalog,
                    vendorsByCategory,
                    scanUserId,
                    category_group_id: null,
                    tender_category_id: null,
                    startPage: result.resume_from || 1,
                    // Used when GeM's pager breaks mid-scan: search again from scratch with the same dates.
                    reopenSearch: async () => {
                        await openAndSearch();
                        await page.clickSearch();
                        await page.waitForSearchSettled();
                        await page.bidCardContainer();
                    },
                });
                break;
            } catch (error) {
                const stopping = result.stopped || (shouldStop && shouldStop());
                if (restart >= SCAN_RESTART_LIMIT || stopping) throw error;
                const message = String(error?.message || error).slice(0, 200);
                result.restarts = restart + 1;
                logger.error(
                    `[scan] ${label}: ${message} — restarting the search from page ${result.resume_from || 1} ` +
                        `in ${SCAN_RESTART_WAIT_MS / 60000} min (restart ${restart + 1}/${SCAN_RESTART_LIMIT})`,
                );
                recordScanTender(result, "skipped", {
                    tender_id: `page ${result.resume_from || 1}`,
                    reason: `GeM stopped answering (${message}); restart ${restart + 1}/${SCAN_RESTART_LIMIT} in ${SCAN_RESTART_WAIT_MS / 60000} min`,
                });
                const waitUntil = Date.now() + SCAN_RESTART_WAIT_MS;
                while (Date.now() < waitUntil) {
                    if (shouldStop && shouldStop()) {
                        result.stopped = true;
                        break;
                    }
                    markScanCurrent(
                        result,
                        `GeM stopped answering — restarting from page ${result.resume_from || 1} in ${Math.ceil((waitUntil - Date.now()) / 60000)} min (restart ${restart + 1}/${SCAN_RESTART_LIMIT})`,
                    );
                    await sleep(driver, Math.min(15000, Math.max(0, waitUntil - Date.now())));
                }
                if (result.stopped) break;
            }
        }
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`Date-range scan failed for "${label}": ${message}`);
        result.error = message.slice(0, 1000);
    }

    return finalizeScanResult(result);
};

const NETWORK_FAILURE = /ECONNRESET|NetworkError|socket|timed? ?out|ETIMEDOUT|ECONNREFUSED|HTTP (403|429|5\d\d)|fetch failed/i;

/**
 * Tracks GeM download health. After 3 network failures in a row it pauses (30s, 60s, ... up to 5 min)
 * instead of hammering a server that is refusing connections.
 */
async function noteDownloadOutcome(driver, result, error = null) {
    if (!error) {
        result.net_failures = 0;
        result.net_pauses = 0;
        return;
    }
    if (!NETWORK_FAILURE.test(String(error?.message || error))) return;
    result.net_failures = (result.net_failures || 0) + 1;
    if (result.net_failures < 3) return;
    const waitMs = Math.min(30000 * 2 ** (result.net_pauses || 0), 300000);
    result.net_pauses = (result.net_pauses || 0) + 1;
    result.net_failures = 0;
    logger.info(`GeM is refusing connections; pausing ${Math.round(waitMs / 1000)}s before continuing`);
    markScanCurrent(result, `GeM is refusing connections — pausing ${Math.round(waitMs / 1000)}s`);
    await sleep(driver, waitMs);
}

/** After the search form is ready: click Search and walk every result page. */
async function crawlSearchResultPages({
    driver,
    page,
    result,
    label,
    first_result_only = false,
    shouldStop = null,
    knownTenderIds,
    missingTextByTenderId,
    categoryPhraseCatalog = null,
    vendorsByCategory = null,
    scanUserId = null,
    category_group_id = null,
    tender_category_id = null,
    reopenSearch = null,
    startPage = 1,
}) {
    markScanCurrent(result, "Searching GeM");
    await page.clickSearch();
    await page.waitForSearchSettled();
    await page.bidCardContainer();

    if (await page.isNoDataFoundVisible()) {
        logger.info(`No tenders found for ${label}`);
        return;
    }

    const summary = await page.readRecordsSummary();
    result.total_records = summary?.total || 0;
    const expectedPages = await page.getLastPageNumber();
    result.expected_pages = expectedPages;
    logger.info(
        `[scan] ${label}: GeM reports ${result.total_records} record(s) over ~${expectedPages} page(s); summary=${JSON.stringify(summary)}`,
    );
    const maxPages = expectedPages + 2;

    // Restart after an outage: skip forward to the page the scan was on (no cards are processed on the way).
    if (startPage > 1) {
        logger.info(`[scan] ${label}: resuming at page ${startPage}`);
        for (let step = 1; step < startPage; step++) {
            markScanCurrent(result, `Resuming: moving to page ${startPage} (${step}/${startPage - 1})`);
            const marker = await page.pageMarker();
            await page.clickNextPage();
            await page.waitForPageChange(marker);
            await page.bidCardContainer();
        }
    }

    let stop = false;
    const stopRequested = () => {
        if (!result.stopped && shouldStop && shouldStop()) {
            result.stopped = true;
            stop = true;
            logger.info(`Stop requested, ending scan of "${label}"`);
        }
        return result.stopped;
    };

    for (let pageNumber = startPage; pageNumber <= maxPages && !stop; pageNumber++) {
        result.resume_from = pageNumber;
        if (stopRequested()) break;
        logger.info(`Downloading page ${pageNumber} of ~${expectedPages} for ${label}...`);
        result.pages_scanned = pageNumber;

        const cards = await page.bidCards();
        result.cards_found += cards.length;
        markScanCurrent(result, `Reading page ${pageNumber} (${cards.length} bids)`);
        logger.info(`[scan] page ${pageNumber}: ${cards.length} bid card(s) found`);
        const pageStartedAt = Date.now();
        const pageCountsAtStart = {
            inserted: result.inserted,
            existing: result.skipped_existing,
            ra: result.skipped_ra,
            failed: result.failed,
            skipped: result.skipped_other,
        };

        for (let cardIndex = 0; cardIndex < cards.length && !stop; cardIndex++) {
            if (stopRequested()) break;
            // One unreadable card must never end the whole scan; it is listed under "Skipped" instead.
            try {
            const card = (await page.bidCards())[cardIndex];
            if (!card) {
                recordScanTender(result, "skipped", {
                    tender_id: `page ${pageNumber} card ${cardIndex + 1}`,
                    reason: "Card disappeared before it could be read (the page changed)",
                });
                continue;
            }

            let cardText = "";
            try {
                cardText = await card.getText();
            } catch (error) {
                logger.error(`Failed to read bid card text: ${error}`);
                recordScanTender(result, "skipped", {
                    tender_id: `page ${pageNumber} card ${cardIndex + 1}`,
                    reason: `Could not read the card text: ${String(error?.message || error).slice(0, 150)}`,
                });
                continue;
            }

            if (isReverseAuctionCard(cardText)) {
                const bidHint =
                    cardText.match(/Bid\s*No\.?\s*:\s*(GEM\/\d{4}\/B\/\d+)/i)?.[1] ||
                    cardText.match(/(GEM\/\d{4}\/B\/\d+)/i)?.[0] ||
                    null;
                const raHint =
                    cardText.match(/RA\s*NO\s*:\s*(GEM\/\d{4}\/R\/\d+)/i)?.[1] ||
                    cardText.match(/(GEM\/\d{4}\/R\/\d+)/i)?.[0] ||
                    "unknown";
                logger.info(
                    `Skipping RA card | ${label} page=${pageNumber} card=${cardIndex + 1} bid=${bidHint || "n/a"} ra=${raHint}`,
                );
                result.skipped_ra += 1;
                recordScanTender(result, "ra", { tender_id: raHint, bid: bidHint });
                continue;
            }

            const tenders = await page.cardBidDownloadLinks(card);
            if (!tenders.length) {
                const cardBid = cardText.match(/(GEM\/\d{4}\/B\/\d+)/i)?.[0] || null;
                logger.info(`Skipping card without a bid document link | page=${pageNumber} bid=${cardBid || "n/a"}`);
                recordScanTender(result, "skipped", {
                    tender_id: cardBid || `page ${pageNumber} card ${cardIndex + 1}`,
                    reason: "No bid document link on the card",
                });
            }
            for (let index = 0; index < tenders.length && !stop; index++) {
                if (stopRequested()) break;
                const freshLinks = await page.cardBidDownloadLinks(
                    (await page.bidCards())[cardIndex],
                );
                const tender = freshLinks[index];
                if (!tender) {
                    recordScanTender(result, "skipped", {
                        tender_id: `page ${pageNumber} card ${cardIndex + 1}`,
                        reason: "Bid link disappeared before download (the page changed)",
                    });
                    continue;
                }

                const tenderId = (await tender.getText()).trim();
                if (!tenderId) {
                    recordScanTender(result, "skipped", {
                        tender_id: `page ${pageNumber} card ${cardIndex + 1}`,
                        reason: "Bid link has no bid number text",
                    });
                    continue;
                }
                markScanCurrent(result, "Checking", tenderId);
                logger.info(
                    `[scan] page ${pageNumber} card ${cardIndex + 1}/${cards.length}: ${tenderId} (${knownTenderIds.has(tenderId) ? "already in DB" : "new"})`,
                );

                if (knownTenderIds.has(tenderId)) {
                    const rowId = knownTenderIds.get(tenderId);

                    // Already in the table: no PDF download (that was what made GeM reset connections).
                    // The result card already shows Start Date / End Date, so only those are refreshed.
                    let refreshNote = null;
                    if (rowId >= 1) {
                        const cardDates = parseGemCardDates(cardText);
                        if (cardDates.start || cardDates.end) {
                            const changed = await updateGemTenderDatesById({
                                id: rowId,
                                start_date_time: cardDates.start,
                                end_date_time: cardDates.end,
                            });
                            if (changed) {
                                refreshNote = `Dates updated from the card (end ${cardDates.end || "—"})`;
                                logger.info(`[scan] ${tenderId}: dates updated from card, end=${cardDates.end}`);
                            }
                        } else {
                            logger.info(`[scan] ${tenderId}: no dates found on the card`);
                        }
                    }

                    // Backfill extracted text from cached media if still missing
                    const pendingBackfill = missingTextByTenderId.get(tenderId);
                    if (pendingBackfill) {
                        try {
                            const backfill = await backfillExtractedTextFromCachedMedia({
                                tenderRow: pendingBackfill,
                                categoryPhraseCatalog,
                                scanUserId,
                            });
                            missingTextByTenderId.delete(tenderId);
                            if (backfill?.filled) {
                                result.skipped_existing += 1;
                                recordScanTender(result, "existing", {
                                    tender_id: tenderId,
                                    backfilled_text: true,
                                });
                                if (backfill.in_scope_phrase) {
                                    result.in_scope += 1;
                                    recordScanTender(result, "in_scope", {
                                        tender_id: tenderId,
                                        phrase: backfill.in_scope_phrase,
                                    });
                                } else if (backfill.out_of_scope_reason) {
                                    result.out_of_scope += 1;
                                    recordScanTender(result, "out_of_scope", {
                                        tender_id: tenderId,
                                        reason: backfill.out_of_scope_reason,
                                    });
                                }
                                if (first_result_only) stop = true;
                                continue;
                            }
                        } catch (error) {
                            logger.error(
                                `Backfill failed for already-inserted ${tenderId}: ${error}`,
                            );
                        }
                    }
                    logger.info(`Skipping already-inserted tender: ${tenderId}`);
                    result.skipped_existing += 1;
                    recordScanTender(result, "existing", {
                        tender_id: tenderId,
                        ...(refreshNote ? { error: refreshNote } : {}),
                    });
                    if (first_result_only) stop = true;
                    continue;
                }

                try {
                    markScanCurrent(result, "Downloading and saving", tenderId);
                    logger.info(`[scan] ${tenderId}: downloading bid document`);
                    const { tenderFile, document, buffer, sessionHeaders } =
                        await downloadTender(driver, tender);
                    const report = {};
                    const changed = await processTender({
                        tenderFile,
                        category_group_id,
                        tender_category_id,
                        tender_id: tenderId,
                        document,
                        buffer,
                        cookieHeader: sessionHeaders.cookieHeader,
                        userAgent: sessionHeaders.userAgent,
                        existingTender: null,
                        report,
                        categoryPhraseCatalog,
                        vendorsByCategory,
                        scanUserId,
                    });
                    await noteDownloadOutcome(driver, result);
                    if (changed) {
                        knownTenderIds.set(tenderId, null);
                        result.inserted += 1;
                        const assignedNames = Array.isArray(report.tender_category_names)
                            ? report.tender_category_names.filter(Boolean)
                            : [];
                        recordScanTender(result, "inserted", {
                            tender_id: tenderId,
                            category: assignedNames.join(", ") || report.tender_category_name || null,
                            percent: report.match_percent ?? null,
                            hits: Array.isArray(report.matched_phrases) ? report.matched_phrases.length : 0,
                            total: report.match_keyword_total ?? null,
                        });
                        if (assignedNames.length) {
                            for (const categoryName of assignedNames) {
                                bumpCategoryCount(result, categoryName);
                            }
                        } else {
                            bumpCategoryCount(
                                result,
                                report.tender_category_name ||
                                    (report.tender_category_id ? null : "Uncategorized"),
                            );
                        }
                        bumpPhraseCounts(
                            result,
                            assignedNames[0] || report.tender_category_name,
                            report.matched_phrases,
                        );
                        if (report.in_scope_phrase) {
                            result.in_scope += 1;
                            recordScanTender(result, "in_scope", {
                                tender_id: tenderId,
                                phrase: report.in_scope_phrase,
                            });
                        } else if (report.out_of_scope_reason) {
                            result.out_of_scope += 1;
                            recordScanTender(result, "out_of_scope", {
                                tender_id: tenderId,
                                reason: report.out_of_scope_reason,
                            });
                        }
                    } else {
                        result.failed += 1;
                        recordScanTender(result, "failed", {
                            tender_id: tenderId,
                            error: report.error || "Not saved",
                        });
                    }
                } catch (error) {
                    logger.error(`Failed download ${tenderId}: ${error}`);
                    await noteDownloadOutcome(driver, result, error);
                    result.failed += 1;
                    recordScanTender(result, "failed", {
                        tender_id: tenderId,
                        error: String(error?.message || error).slice(0, 300),
                    });
                }

                if (first_result_only) stop = true;
                await sleep(driver, DELAY_SHORT);
            }
            } catch (error) {
                logger.error(`Card ${cardIndex + 1} on page ${pageNumber} failed: ${error}`);
                recordScanTender(result, "skipped", {
                    tender_id: `page ${pageNumber} card ${cardIndex + 1}`,
                    reason: `Card failed: ${String(error?.message || error).slice(0, 200)}`,
                });
            }
        }

        if (stop) break;

        const current = await page.readRecordsSummary();
        logger.info(
            `[scan] page ${pageNumber} done in ${Math.round((Date.now() - pageStartedAt) / 1000)}s: ` +
                `+${result.inserted - pageCountsAtStart.inserted} added, ` +
                `${result.skipped_existing - pageCountsAtStart.existing} existing, ` +
                `${result.skipped_ra - pageCountsAtStart.ra} RA, ` +
                `${result.failed - pageCountsAtStart.failed} failed, ` +
                `${result.skipped_other - pageCountsAtStart.skipped} skipped; summary=${JSON.stringify(current)}`,
        );
        if (current && current.to >= current.total) {
            logger.info(`[scan] last page reached (${current.to} of ${current.total} records)`);
            break;
        }
        result.resume_from = pageNumber + 1;
        const summaryNow = current;
        const moreExpected = summaryNow
            ? summaryNow.to < summaryNow.total
            : pageNumber < expectedPages;
        markScanCurrent(result, `Opening page ${pageNumber + 1}`);
        logger.info(
            `[scan] opening page ${pageNumber + 1}: more results expected=${moreExpected}, Next link present=${await page.hasNextPage()}`,
        );
        let opened = false;
        try {
            opened = await goToNextPage(driver, page, pageNumber, {
                moreExpected,
                reopen: reopenSearch
                    ? async (targetPage) => {
                          markScanCurrent(result, `Refreshing GeM, entering the dates again and jumping to page ${targetPage}`);
                          await reopenSearch();
                          for (let step = 1; step < targetPage; step++) {
                              const marker = await page.pageMarker();
                              await page.clickNextPage();
                              await page.waitForPageChange(marker);
                              await page.bidCardContainer();
                          }
                      }
                    : null,
                onWait: (waitMs, attempt) =>
                    markScanCurrent(
                        result,
                        `Page ${pageNumber + 1} did not load; waiting ${Math.round(waitMs / 1000)}s (try ${attempt})`,
                    ),
            });
        } catch (error) {
            recordScanTender(result, "skipped", {
                tender_id: `page ${pageNumber + 1}`,
                reason: `Scan stopped: ${String(error?.message || error).slice(0, 200)}`,
            });
            throw error;
        }
        if (!opened) {
            logger.info(`[scan] no further page after page ${pageNumber}; ending`);
            break;
        }
        logger.info(`[scan] page ${pageNumber + 1} opened: ${JSON.stringify(await page.readRecordsSummary())}`);
    }

    if (!first_result_only && !result.stopped && result.pages_scanned < expectedPages) {
        result.ended_early = true;
        logger.info(
            `Reached last page at ${result.pages_scanned} (expected ${expectedPages}) for ${label}`,
        );
    }
}
