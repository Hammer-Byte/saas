import { describe, expect, test } from "bun:test";
import { toGemDisplayDate } from "../libs/gem_scan_dates.js";

/**
 * Simulated GeM Advance Search date fields + prepareDateRangeSearch logic
 * (mirrors libs/tenderer/gem_pom.js selectors without Selenium).
 */
function createFakeForm() {
    return {
        "#from_date_bid": "",
        "#to_date_bid": "",
        "#bno": "GEM/2026/B/1",
        "#categorybid": "123",
    };
}

function simulateSetDateField(fields, role, displayDate) {
    const selectors =
        role === "start"
            ? ["#from_date_bid", "#bid_start_date", "#start_date"]
            : ["#to_date_bid", "#bid_end_date", "#end_date"];
    for (const selector of selectors) {
        if (Object.prototype.hasOwnProperty.call(fields, selector)) {
            fields[selector] = displayDate;
            return { ok: true, selector, value: displayDate };
        }
    }
    return { ok: false, reason: "date_field_not_found" };
}

function simulatePrepareDateRangeSearch({ startDisplay, endDisplay }) {
    const fields = createFakeForm();
    const start = simulateSetDateField(fields, "start", startDisplay);
    const end = simulateSetDateField(fields, "end", endDisplay);
    fields["#bno"] = "";
    fields["#categorybid"] = "";
    return { start, end, fields };
}

describe("simulated GeM date-range form", () => {
    test("sets Bid End Date From/To and clears bid/category", () => {
        const startDisplay = toGemDisplayDate("2026-12-24");
        const endDisplay = toGemDisplayDate("2026-12-24");
        const prepared = simulatePrepareDateRangeSearch({ startDisplay, endDisplay });
        expect(prepared.start.ok).toBe(true);
        expect(prepared.end.ok).toBe(true);
        expect(prepared.fields["#from_date_bid"]).toBe("2026-12-24");
        expect(prepared.fields["#to_date_bid"]).toBe("2026-12-24");
        expect(prepared.fields["#bno"]).toBe("");
        expect(prepared.fields["#categorybid"]).toBe("");
    });

    test("custom range keeps distinct from and to", () => {
        const prepared = simulatePrepareDateRangeSearch({
            startDisplay: "2026-12-20",
            endDisplay: "2026-12-30",
        });
        expect(prepared.fields["#from_date_bid"]).toBe("2026-12-20");
        expect(prepared.fields["#to_date_bid"]).toBe("2026-12-30");
    });
});
