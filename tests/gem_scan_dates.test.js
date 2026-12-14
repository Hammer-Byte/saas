import { describe, expect, test } from "bun:test";
import {
    defaultGemScanDateRange,
    msUntilNextIstMidnight,
    parseGemScanDateRange,
    toGemDisplayDate,
} from "../libs/gem_scan_dates.js";
import { addIstCalendarDays, getIstDate } from "../libs/date.js";

describe("gem_scan_dates", () => {
    test("default range is today+10 IST for both start and end", () => {
        const fixed = new Date("2026-12-14T10:00:00+05:30");
        const { start, end } = defaultGemScanDateRange(fixed);
        const expected = addIstCalendarDays(getIstDate(fixed), 10);
        expect(start).toBe(expected);
        expect(end).toBe(expected);
        expect(start).toBe("2026-12-24");
    });

    test("toGemDisplayDate keeps YYYY-MM-DD for GeM datepicker", () => {
        expect(toGemDisplayDate("2026-12-24")).toBe("2026-12-24");
        expect(toGemDisplayDate("bad")).toBeNull();
    });

    test("parseGemScanDateRange validates order", () => {
        expect(parseGemScanDateRange({ start: "2026-12-24", end: "2026-12-24" })).toEqual({
            ok: true,
            start: "2026-12-24",
            end: "2026-12-24",
        });
        expect(parseGemScanDateRange({ start: "2026-12-25", end: "2026-12-24" }).ok).toBe(false);
        expect(parseGemScanDateRange({ start: "24-12-2026", end: "24-12-2026" }).ok).toBe(false);
    });

    test("msUntilNextIstMidnight is positive and under 24h", () => {
        const wait = msUntilNextIstMidnight(new Date("2026-12-14T15:30:00+05:30"));
        expect(wait).toBeGreaterThan(0);
        expect(wait).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
    });
});

describe("adhoc bid vs free-text mode", () => {
    const bidNumberRe = /^GEM\/\d{4}\/B\/\d+$/i;

    function modeForLine(keyword) {
        return bidNumberRe.test(keyword) ? "advance_search" : "all_bids";
    }

    test("bid numbers use advance_search", () => {
        expect(modeForLine("GEM/2026/B/8332966")).toBe("advance_search");
    });

    test("free text uses all_bids", () => {
        expect(modeForLine("backup storage server")).toBe("all_bids");
    });
});
