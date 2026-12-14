import { describe, expect, test } from "bun:test";
import { toGemDisplayDate } from "../libs/gem_scan_dates.js";

/**
 * Simulated date-range crawl path: form prep → fake cards → skip existing vs insert.
 * No live GeM / Selenium.
 */

function createScanResult(label) {
    return {
        keyword: label,
        search_mode: "advance_search",
        item_type: "date_range",
        inserted: 0,
        skipped_existing: 0,
        skipped_ra: 0,
        failed: 0,
        in_scope: 0,
        out_of_scope: 0,
        tenders: [],
        pages_scanned: 0,
        cards_found: 0,
        outcome: "completed",
        error: null,
    };
}

async function simulateDateRangeCrawl({
    start,
    end,
    cards,
    knownIds,
    processTender,
}) {
    const startDisplay = toGemDisplayDate(start);
    const endDisplay = toGemDisplayDate(end);
    const label = `dates ${start} → ${end}`;
    const result = createScanResult(label);

    if (!startDisplay || !endDisplay) {
        result.error = "Invalid start/end dates";
        result.outcome = "failed";
        return result;
    }

    // Form prep
    const form = {
        bid_start: "",
        bid_end: "",
        bno: "x",
        category: "y",
        searched: false,
    };
    form.bid_start = startDisplay;
    form.bid_end = endDisplay;
    form.bno = "";
    form.category = "";
    form.searched = true;

    expect(form.bid_start).toBe(startDisplay);
    expect(form.bid_end).toBe(endDisplay);
    expect(form.bno).toBe("");
    expect(form.category).toBe("");
    expect(form.searched).toBe(true);

    result.pages_scanned = 1;
    result.cards_found = cards.length;

    for (const card of cards) {
        const tenderId = String(card.tender_id || "").trim();
        if (!tenderId) {
            result.failed += 1;
            continue;
        }
        if (knownIds.has(tenderId)) {
            result.skipped_existing += 1;
            result.tenders.push({ tender_id: tenderId, status: "skipped_existing" });
            continue;
        }
        const processed = await processTender(card);
        if (processed?.error) {
            result.failed += 1;
            result.tenders.push({ tender_id: tenderId, status: "failed", error: processed.error });
            continue;
        }
        knownIds.add(tenderId);
        result.inserted += 1;
        if (processed?.in_scope) {
            result.in_scope += 1;
            result.tenders.push({
                tender_id: tenderId,
                status: "inserted",
                in_scope: true,
                phrase: processed.phrase,
                extracted_text: processed.extracted_text,
                in_scope_phrases_json: processed.in_scope_phrases_json,
            });
        } else {
            result.out_of_scope += 1;
            result.tenders.push({
                tender_id: tenderId,
                status: "inserted",
                in_scope: false,
                extracted_text: processed?.extracted_text,
                in_scope_phrases_json: processed?.in_scope_phrases_json,
            });
        }
    }

    return result;
}

describe("simulated date-range crawler path", () => {
    test("skips known ids and inserts new with phrase fields", async () => {
        const knownIds = new Set(["GEM/2026/B/1"]);
        const cards = [
            { tender_id: "GEM/2026/B/1", href: "/a" },
            { tender_id: "GEM/2026/B/2", href: "/b" },
            { tender_id: "GEM/2026/B/3", href: "/c" },
        ];

        const result = await simulateDateRangeCrawl({
            start: "2026-12-24",
            end: "2026-12-24",
            cards,
            knownIds,
            processTender: async (card) => {
                const text = `SOW for ${card.tender_id} includes backup storage`;
                const phrases = ["backup storage"];
                const matched = phrases.filter((p) =>
                    text.toLowerCase().includes(p.toLowerCase()),
                );
                return {
                    extracted_text: text,
                    in_scope_phrases_json: JSON.stringify(matched),
                    in_scope: matched.length > 0,
                    phrase: matched[0] || null,
                };
            },
        });

        expect(result.skipped_existing).toBe(1);
        expect(result.inserted).toBe(2);
        expect(result.in_scope).toBe(2);
        expect(result.out_of_scope).toBe(0);
        expect(knownIds.has("GEM/2026/B/2")).toBe(true);

        const inserted = result.tenders.filter((t) => t.status === "inserted");
        expect(inserted[0].extracted_text).toContain("backup storage");
        expect(JSON.parse(inserted[0].in_scope_phrases_json)).toEqual(["backup storage"]);
    });

    test("rejects invalid dates before crawl", async () => {
        const result = await simulateDateRangeCrawl({
            start: "24-12-2026",
            end: "24-12-2026",
            cards: [],
            knownIds: new Set(),
            processTender: async () => ({}),
        });
        expect(result.outcome).toBe("failed");
        expect(result.error).toBe("Invalid start/end dates");
        expect(result.inserted).toBe(0);
    });
});

describe("adhoc line split", () => {
    function splitAdhocLines(raw) {
        const seen = new Set();
        const out = [];
        for (const line of String(raw || "")
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)) {
            const key = line.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(line.slice(0, 255));
            if (out.length >= 50) break;
        }
        return out;
    }

    const bidNumberRe = /^GEM\/\d{4}\/B\/\d+$/i;

    test("splits lines, dedupes, picks modes", () => {
        const lines = splitAdhocLines(
            "GEM/2026/B/8332966\nbackup server\nGEM/2026/B/8332966\n\n  cloud storage  ",
        );
        expect(lines).toEqual([
            "GEM/2026/B/8332966",
            "backup server",
            "cloud storage",
        ]);
        expect(lines.map((k) => (bidNumberRe.test(k) ? "advance_search" : "all_bids"))).toEqual([
            "advance_search",
            "all_bids",
            "all_bids",
        ]);
    });
});
