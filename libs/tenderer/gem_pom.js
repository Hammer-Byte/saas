import { By, until } from "selenium-webdriver";

export const GEM_SEARCH_MODES = {
    ADVANCE_SEARCH: "advance_search",
    ALL_BIDS: "all_bids",
};

/** Shared card / pagination helpers for GeM bid listing pages. */
class GemListingPage {
    static path = "";

    static xpath = {
        noDataFound:
            "//div[@id='bidCard']//*[contains(normalize-space(.),'No data found')]",
        bidCardContainer: "//div[@id='bidCard']",
        // Direct children only — avoid matching nested .card-body.
        bidCards: "//div[@id='bidCard']/div[@class='card']",
        tenderDownloadLinks:
            "//div[@id='bidCard']//a[contains(@class,'bid_no_hover') and (contains(@href,'showbidDocument') or contains(@href,'showdirectradocumentPdf') or contains(@href,'showradocumentPdf'))]",
        cardBidDownloadLinks:
            ".//a[contains(@class,'bid_no_hover') and (contains(@href,'showbidDocument') or contains(@href,'showdirectradocumentPdf') or contains(@href,'showradocumentPdf'))]",
        paginationContainer: "//div[@id='light-pagination']",
        nextPageButton: "//div[@id='light-pagination']//a[contains(@class,'next')]",
        prevPageButton: "//div[@id='light-pagination']//a[contains(@class,'prev')]",
        activePage: "//div[@id='light-pagination']//span[contains(@class,'current')]",
        pageLinks:
            "//div[@id='light-pagination']//a[contains(@class,'page-link') and not(contains(@class,'next')) and not(contains(@class,'prev'))]",
        recordsSummary: "//div[@id='bidCard']//*[contains(normalize-space(.),'records of')]",
        loadingSpinner: "//div[@id='bidCard']//img[contains(@src,'gemloader.gif')]",
    };

    constructor(driver, baseUrl) {
        this.driver = driver;
        this.baseUrl = baseUrl;
    }

    url() {
        return `${this.baseUrl}${this.constructor.path}`;
    }

    by(key) {
        return By.xpath(this.constructor.xpath[key]);
    }

    async clickElement(element) {
        await this.driver.executeScript(
            "arguments[0].scrollIntoView({block:'center', inline:'nearest'});",
            element,
        );
        await this.driver.sleep(200);
        try {
            await element.click();
        } catch {
            await this.driver.executeScript("arguments[0].click();", element);
        }
    }

    async searchButton() {
        return this.driver.findElement(this.by("searchButton"));
    }

    async clickSearch() {
        await this.clickElement(await this.searchButton());
    }

    async waitForSearchSettled(timeoutMs = 30000) {
        await this.driver.wait(async () => {
            const spinners = await this.driver.findElements(this.by("loadingSpinner"));
            for (const spinner of spinners) {
                try {
                    if (await spinner.isDisplayed()) {
                        return false;
                    }
                } catch {
                    // Stale spinner node means the loader was replaced.
                }
            }

            if (await this.isNoDataFoundVisible()) {
                return true;
            }

            const cards = await this.driver.findElements(this.by("bidCards"));
            return cards.length > 0;
        }, timeoutMs);
    }

    async isNoDataFoundVisible() {
        const elements = await this.driver.findElements(this.by("noDataFound"));
        if (!elements.length) return false;
        try {
            return elements[0].isDisplayed();
        } catch {
            return false;
        }
    }

    async bidCardContainer() {
        return this.driver.findElement(this.by("bidCardContainer"));
    }

    async paginationContainer() {
        return this.driver.findElement(this.by("paginationContainer"));
    }

    async isPaginationVisible() {
        const elements = await this.driver.findElements(this.by("paginationContainer"));
        if (!elements.length) return false;
        try {
            return elements[0].isDisplayed();
        } catch {
            return false;
        }
    }

    async getLastPageNumber() {
        const summaries = await this.driver.findElements(this.by("recordsSummary"));
        if (summaries.length) {
            const text = await summaries[0].getText();
            const match = text.match(/records of\s+([\d,]+)\s+records/i);
            if (match) {
                const totalRecords = parseInt(match[1].replace(/,/g, ""), 10);
                if (Number.isFinite(totalRecords) && totalRecords > 0) {
                    return Math.ceil(totalRecords / 10);
                }
            }
        }

        const links = await this.driver.findElements(this.by("pageLinks"));
        if (!links.length) return 1;

        const lastText = (await links[links.length - 1].getText()).trim();
        const lastPage = parseInt(lastText, 10);
        return Number.isFinite(lastPage) && lastPage > 0 ? lastPage : 1;
    }

    async bidCards() {
        return this.driver.findElements(this.by("bidCards"));
    }

    async tenderDownloadLinks() {
        return this.driver.findElements(this.by("tenderDownloadLinks"));
    }

    async cardBidDownloadLinks(card) {
        return card.findElements(By.xpath(this.constructor.xpath.cardBidDownloadLinks));
    }

    async nextPageButton() {
        return this.driver.findElement(this.by("nextPageButton"));
    }

    async hasNextPage() {
        const links = await this.driver.findElements(this.by("nextPageButton"));
        return links.length > 0;
    }

    /** Parses "Showing X - Y records of N records"; null when absent. */
    async readRecordsSummary() {
        const text = await this.driver.executeScript(
            "const el = document.getElementById('bidCard'); return el ? el.innerText : '';",
        );
        const match = String(text || "").match(
            /Showing\s+([\d,]+)\s*-\s*([\d,]+)\s+records\s+of\s+([\d,]+)\s+records/i,
        );
        if (!match) return null;
        const toNumber = (value) => parseInt(value.replace(/,/g, ""), 10);
        return { from: toNumber(match[1]), to: toNumber(match[2]), total: toNumber(match[3]) };
    }

    /** Identifies the page currently rendered (range + first bid), to detect a page change. */
    async pageMarker() {
        return this.driver.executeScript(`
            const container = document.getElementById("bidCard");
            if (!container) return "";
            const range = (container.innerText.match(/Showing[^\\n]*?records of[^\\n]*?records/i) || [""])[0];
            const firstBid = container.querySelector(".bid_no_hover");
            return range + "|" + (firstBid ? firstBid.textContent.trim() : "");
        `);
    }

    async waitForPageChange(previousMarker, timeoutMs = 30000) {
        await this.driver.wait(async () => {
            const marker = await this.pageMarker();
            return !!marker && marker !== previousMarker;
        }, timeoutMs);
        await this.waitForSearchSettled(timeoutMs);
    }

    /** Click the numbered pager link (fallback when "Next" does not respond). False if that number is not shown. */
    async clickPageNumber(number) {
        const links = await this.driver.findElements(this.by("pageLinks"));
        for (const link of links) {
            if ((await link.getText()).trim() === String(number)) {
                await this.clickElement(link);
                return true;
            }
        }
        return false;
    }

    async clickNextPage() {
        await this.clickElement(await this.nextPageButton());
    }

    async prevPageButton() {
        return this.driver.findElement(this.by("prevPageButton"));
    }

    async recordsSummary() {
        return this.driver.findElement(this.by("recordsSummary"));
    }
}

/** GeM /advance-search — category dropdown, Bid number, or Bid End Date From/To. */
export class GemPage extends GemListingPage {
    static path = "/advance-search";

    static xpath = {
        ...GemListingPage.xpath,
        categorySelect: "//select[@id='categorybid']",
        bidNumberInput: "//input[@id='bno']",
        searchButton: "//a[@id='searchByBid']",
    };

    mode = GEM_SEARCH_MODES.ADVANCE_SEARCH;

    async open() {
        await this.driver.get(this.url());
        await this.driver.wait(until.elementLocated(this.by("categorySelect")), 20000);
        await this.driver.wait(until.elementLocated(this.by("searchButton")), 20000);
        await this.driver.sleep(1000);
    }

    async clearBidNumber() {
        await this.driver.executeScript(`
            const input = document.querySelector("#bno");
            if (input) {
                input.value = "";
                input.dispatchEvent(new Event("input", { bubbles: true }));
                input.dispatchEvent(new Event("change", { bubbles: true }));
            }
        `);
    }

    async clearCategory() {
        await this.driver.executeScript(`
            const select = document.querySelector("#categorybid");
            if (!select) return;
            if (window.jQuery) {
                window.jQuery(select).val("").trigger("change");
            } else {
                select.value = "";
                select.dispatchEvent(new Event("change", { bubbles: true }));
            }
        `);
    }

    /**
     * Set a GeM Bid End Date (From)/(To) field.
     * Live fields: #from_date_bid / #to_date_bid, jQuery UI dateFormat "yy-mm-dd".
     * @param {"start"|"end"} role start=From, end=To
     * @param {string} displayDate YYYY-MM-DD (preferred) or DD-MM-YYYY
     */
    async setDateField(role, displayDate) {
        const value = String(displayDate || "").trim();
        if (!value) return { ok: false, reason: "empty_date" };
        const result = await this.driver.executeScript(
            `
            const role = String(arguments[0] || "");
            const raw = String(arguments[1] || "").trim();

            const parseDate = (text) => {
                let m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);
                if (m) return { date: new Date(+m[1], +m[2] - 1, +m[3]), iso: text };
                m = /^(\\d{2})-(\\d{2})-(\\d{4})$/.exec(text);
                if (m) {
                    const iso = m[3] + "-" + m[2] + "-" + m[1];
                    return { date: new Date(+m[3], +m[2] - 1, +m[1]), iso };
                }
                return null;
            };

            const parsed = parseDate(raw);
            if (!parsed || Number.isNaN(parsed.date.getTime())) {
                return { ok: false, reason: "invalid_date" };
            }
            const iso = parsed.iso;

            // role "start" = Bid End Date (From); "end" = Bid End Date (To)
            const selectors =
                role === "start"
                    ? ["#from_date_bid", "input#from_date_bid"]
                    : ["#to_date_bid", "input#to_date_bid"];

            const setValue = (input) => {
                input.removeAttribute("readonly");
                input.focus();
                if (window.jQuery) {
                    const $input = window.jQuery(input);
                    if ($input.datepicker) {
                        try { $input.datepicker("setDate", parsed.date); } catch (e) {}
                        try { $input.datepicker("hide"); } catch (e) {}
                    }
                    // Ensure displayed/posted value matches GeM's yy-mm-dd format.
                    if (String(input.value || "").trim() !== iso) {
                        $input.val(iso);
                    }
                    $input.trigger("input").trigger("change").trigger("blur");
                } else {
                    input.value = iso;
                    input.setAttribute("value", iso);
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                    input.dispatchEvent(new Event("change", { bubbles: true }));
                    input.dispatchEvent(new Event("blur", { bubbles: true }));
                }
                const current = String(input.value || "").trim();
                return current === iso || current === raw;
            };

            let found = false;
            for (const selector of selectors) {
                let input = null;
                try { input = document.querySelector(selector); } catch (e) { continue; }
                if (!input) continue;
                found = true;
                const tabPane = input.closest(".tab-pane");
                if (tabPane && !tabPane.classList.contains("active") && !tabPane.classList.contains("show")) {
                    // Still try — Bid/RA Details pane is usually active on open.
                }
                if (setValue(input)) {
                    return { ok: true, selector, value: input.value };
                }
                return {
                    ok: false,
                    reason: "date_value_rejected",
                    selector,
                    got: String(input.value || ""),
                    wanted: iso,
                };
            }

            // Fallback: label text near Bid End Date (From)/(To).
            const needle =
                role === "start"
                    ? /bid\\s*end\\s*date\\s*\\(?\\s*from\\s*\\)?/i
                    : /bid\\s*end\\s*date\\s*\\(?\\s*to\\s*\\)?/i;
            const labels = Array.from(document.querySelectorAll("label, span, td, th, div"));
            for (const node of labels) {
                const text = String(node.textContent || "").replace(/\\s+/g, " ").trim();
                if (!needle.test(text) || text.length > 48) continue;
                const root = node.closest("tr, .form-group, .row, .col, .input-group, div") || node.parentElement;
                const input = root && root.querySelector("input.datepicker, input.hasDatepicker, input[type='text']");
                if (!input) continue;
                found = true;
                if (setValue(input)) {
                    return { ok: true, selector: "label-near", value: input.value };
                }
            }
            return {
                ok: false,
                reason: found ? "date_value_rejected" : "date_field_not_found",
            };
            `,
            role,
            value,
        );
        return result || { ok: false, reason: "script_failed" };
    }

    async setBidEndDateFrom(displayDate) {
        return await this.setDateField("start", displayDate);
    }

    async setBidEndDateTo(displayDate) {
        return await this.setDateField("end", displayDate);
    }

    /** Clear category + bid number, set Bid End Date (From)/(To) for a date-range scan. */
    async prepareDateRangeSearch({ startDisplay, endDisplay }) {
        await this.clearCategory();
        await this.clearBidNumber();
        const start = await this.setBidEndDateFrom(startDisplay);
        const end = await this.setBidEndDateTo(endDisplay);
        return { start, end };
    }

    async setBidNumber(bidNumber) {
        const value = String(bidNumber || "").trim();
        await this.clearBidNumber();
        const input = await this.driver.findElement(this.by("bidNumberInput"));
        await input.clear();
        await input.sendKeys(value);
    }

    /**
     * Match a GeM Category Select2 option for the keyword, then select it.
     * exact_search: option text must equal the keyword (case-insensitive).
     * otherwise: prefer exact, then starts-with, then contains.
     * @returns {{ ok: boolean, text?: string, value?: string }}
     */
    async selectCategoryByKeyword(keyword, exactSearch = false) {
        const result = await this.driver.executeScript(
            `
            const keyword = String(arguments[0] || "").trim();
            const exactSearch = !!arguments[1];
            const select = document.querySelector("#categorybid");
            if (!select || !keyword) {
                return { ok: false, reason: "missing_select_or_keyword" };
            }

            const normalize = (value) => String(value || "").trim().toLowerCase();
            const needle = normalize(keyword);
            const options = Array.from(select.options).filter((option) => option.value);

            let match = options.find((option) => normalize(option.textContent) === needle);
            if (!match && !exactSearch) {
                match =
                    options.find((option) => normalize(option.textContent).startsWith(needle)) ||
                    options.find((option) => normalize(option.textContent).includes(needle));
            }

            if (!match) {
                return { ok: false, reason: "no_category_match" };
            }

            if (window.jQuery) {
                window.jQuery(select).val(match.value).trigger("change");
            } else {
                select.value = match.value;
                select.dispatchEvent(new Event("change", { bubbles: true }));
            }

            return {
                ok: true,
                text: String(match.textContent || "").trim(),
                value: match.value,
            };
            `,
            keyword,
            exactSearch,
        );

        return result && typeof result === "object" ? result : { ok: false };
    }
}

/** GeM /all-bids — keyword search (Exact Search / Contains). */
export class GemAllBidsPage extends GemListingPage {
    static path = "/all-bids";

    static xpath = {
        ...GemListingPage.xpath,
        searchTypeDropdown: "//button[contains(@class,'searchtype')]",
        exactSearchOption: "//ul[@role='menu']//a[normalize-space()='Exact Search']",
        containsSearchOption: "//ul[@role='menu']//a[normalize-space()='Contains']",
        searchInput: "//input[@name='searchBid' and @placeholder='Enter Keyword']",
        searchButton: "//button[@id='searchBidRA' and contains(@class,'search_btn')]",
    };

    mode = GEM_SEARCH_MODES.ALL_BIDS;

    /**
     * /all-bids already shows the full unfiltered list when it opens, so "cards are visible" does not mean the
     * search has answered. Arm a flag before clicking Search and wait for the all-bids-data response.
     */
    async clickSearch() {
        const armed = await this.driver.executeScript(`
            if (!window.jQuery) return false;
            const input = document.querySelector("#searchBid");
            window.__gemSearch = { armed: true, done: false, sent: 0, last: null, keyword: input ? String(input.value || "") : "" };
            if (!window.__gemSearchHook) {
                window.__gemSearchHook = true;
                window.jQuery(document).ajaxSend(function (event, xhr, settings) {
                    const state = window.__gemSearch;
                    if (state && state.armed && String(settings.url || "").indexOf("all-bids-data") !== -1) state.sent++;
                });
                window.jQuery(document).ajaxComplete(function (event, xhr, settings) {
                    const state = window.__gemSearch;
                    if (state && state.armed && String(settings.url || "").indexOf("all-bids-data") !== -1) state.last = xhr.status;
                    if (!state || !state.armed || String(settings.url || "").indexOf("all-bids-data") === -1) return;
                    // Only the answer to the keyword typed above counts (the page's own first load finishes later at times).
                    let payload = "";
                    try { payload = decodeURIComponent(String(settings.data || "").replace(/\\+/g, " ")); } catch (e) {}
                    const wanted = '"searchBid":' + JSON.stringify(state.keyword);
                    if (payload.indexOf(wanted) !== -1) state.done = true;
                });
            }
            return true;
        `);
        this.searchArmed = !!armed;
        await super.clickSearch();
    }

    async waitForSearchSettled(timeoutMs = 30000) {
        if (this.searchArmed) {
            try {
                await this.driver.wait(
                    () => this.driver.executeScript("return !!(window.__gemSearch && window.__gemSearch.done)"),
                    timeoutMs,
                    "GeM did not answer the search",
                );
            } catch (error) {
                // Say what the page looked like, so a timeout on the server can be understood from the log.
                const state = await this.driver
                    .executeScript(
                        `const input = document.querySelector("#searchBid");
                         return JSON.stringify({
                             url: location.href.slice(0, 120),
                             title: document.title.slice(0, 80),
                             typed: input ? input.value : null,
                             armed: window.__gemSearch || null,
                             jquery: !!window.jQuery,
                             busy: !!(window.jQuery && window.jQuery.active),
                             text: (document.body ? document.body.innerText : "").replace(/\\s+/g, " ").slice(0, 160),
                         });`,
                    )
                    .catch((stateError) => `page not readable: ${stateError?.message || stateError}`);
                throw new Error(`${error.message} | page: ${state}`);
            }
            await this.waitForAjaxIdle(15000);
            await this.driver.executeScript("if (window.__gemSearch) window.__gemSearch.armed = false;");
            this.searchArmed = false;
            await this.driver.sleep(500);
        }
        await super.waitForSearchSettled(timeoutMs);
    }

    /** Waits (up to timeoutMs, never throws) until the page has no request in flight, held for 1s. */
    async waitForAjaxIdle(timeoutMs = 30000) {
        const deadline = Date.now() + timeoutMs;
        let idleSince = 0;
        while (Date.now() < deadline) {
            const busy = await this.driver
                .executeScript("return !!(window.jQuery && window.jQuery.active > 0);")
                .catch(() => false);
            if (busy) idleSince = 0;
            else if (!idleSince) idleSince = Date.now();
            else if (Date.now() - idleSince >= 1000) return true;
            await this.driver.sleep(250);
        }
        return false;
    }

    async open() {
        // GeM at times serves a half-loaded or blocked page: load it again once before giving up.
        for (let attempt = 1; ; attempt++) {
            try {
                await this.driver.get(this.url());
                await this.driver.wait(until.elementLocated(this.by("searchTypeDropdown")), 20000);
                await this.driver.wait(until.elementLocated(this.by("searchInput")), 20000);
                break;
            } catch (error) {
                if (attempt >= 2) {
                    const state = await this.driver
                        .executeScript(
                            `return JSON.stringify({ url: location.href.slice(0, 120), title: document.title.slice(0, 80), text: (document.body ? document.body.innerText : "").replace(/\\s+/g, " ").slice(0, 160) });`,
                        )
                        .catch(() => "page not readable");
                    throw new Error(`${error.message} | page: ${state}`);
                }
            }
        }
        // Let the page finish loading its own full list, or that answer can arrive after the search and replace it.
        await this.waitForAjaxIdle(30000);
        await this.driver.sleep(1000);
    }

    async searchTypeDropdown() {
        return this.driver.findElement(this.by("searchTypeDropdown"));
    }

    async exactSearchOption() {
        return this.driver.findElement(this.by("exactSearchOption"));
    }

    async containsSearchOption() {
        return this.driver.findElement(this.by("containsSearchOption"));
    }

    async searchInput() {
        return this.driver.findElement(this.by("searchInput"));
    }

    /** Open the search-type dropdown and pick Exact Search or Contains. */
    async selectSearchType(exactSearch = false) {
        await this.clickElement(await this.searchTypeDropdown());
        await this.driver.sleep(300);
        const option = exactSearch
            ? await this.exactSearchOption()
            : await this.containsSearchOption();
        await this.clickElement(option);
        await this.driver.sleep(300);
    }

    async setKeyword(keyword) {
        const value = String(keyword || "").trim();
        const input = await this.searchInput();
        await input.clear();
        await input.sendKeys(value);
    }

    /**
     * Sets the Bid End Date From / To filters (#fromEndDate / #toEndDate, jQuery UI format yy-mm-dd).
     * @param {{ start: string, end: string }} range YYYY-MM-DD
     * @returns {{ ok: boolean, from?: string, to?: string, reason?: string }}
     */
    async setBidEndDateRange({ start, end }) {
        const result = await this.driver.executeScript(
            `
            const [startIso, endIso] = arguments;
            const parse = (text) => {
                const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(String(text || "").trim());
                return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
            };
            const from = document.querySelector("#fromEndDate");
            const to = document.querySelector("#toEndDate");
            const startDate = parse(startIso);
            const endDate = parse(endIso);
            if (!from || !to) return { ok: false, reason: "date_fields_not_found" };
            if (!startDate || !endDate) return { ok: false, reason: "invalid_date" };
            for (const [input, date, iso] of [[from, startDate, startIso], [to, endDate, endIso]]) {
                input.removeAttribute("readonly");
                if (window.jQuery) {
                    const $input = window.jQuery(input);
                    try { $input.datepicker("setDate", date); } catch (e) {}
                    try { $input.datepicker("hide"); } catch (e) {}
                    if (String(input.value || "").trim() !== iso) $input.val(iso);
                    $input.trigger("input").trigger("change");
                } else {
                    input.value = iso;
                    input.dispatchEvent(new Event("change", { bubbles: true }));
                }
            }
            const ok = from.value.trim() === startIso && to.value.trim() === endIso;
            return { ok, from: from.value, to: to.value, reason: ok ? undefined : "date_value_rejected" };
            `,
            String(start || ""),
            String(end || ""),
        );
        return result || { ok: false, reason: "script_failed" };
    }

    /** Opens /all-bids, picks Contains/Exact, types the keyword and sets the Bid End Date range. */
    async prepareKeywordSearch({ keyword, exactSearch = false, start, end }) {
        await this.open();
        await this.selectSearchType(!!exactSearch);
        await this.setKeyword(keyword);
        const dates = await this.setBidEndDateRange({ start, end });
        if (!dates?.ok) {
            throw new Error(
                `Could not set GeM bid end dates (${dates?.reason || "failed"}, got ${dates?.from || "?"} → ${dates?.to || "?"})`,
            );
        }
        return dates;
    }
}
