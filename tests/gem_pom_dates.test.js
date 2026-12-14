import { describe, expect, test } from "bun:test";
import { toGemDisplayDate } from "../libs/gem_scan_dates.js";

/**
 * Simulated GeM Advance Search date fields + prepareDateRangeSearch logic
 * (mirrors libs/tenderer/gem_pom.js selectors without Selenium).
 */
function createFakeForm() {
    return {
        "#bid_start_date": "",
        "#bid_end_date": "",
        "#bno": "GEM/2026/B/1",
        "#categorybid": "123",
    };
}

function simulateSetDateField(fields, role, displayDate) {
    const selectors =
        role === "start"
            ? ["#bid_start_date", "#bidStartDate", "#start_date"]
            : ["#bid_end_date", "#bidEndDate", "#end_date"];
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
    test("sets bid start and end and clears bid/category", () => {
        const startDisplay = toGemDisplayDate("2026-12-24");
        const endDisplay = toGemDisplayDate("2026-12-24");
        const prepared = simulatePrepareDateRangeSearch({ startDisplay, endDisplay });
        expect(prepared.start.ok).toBe(true);
        expect(prepared.end.ok).toBe(true);
        expect(prepared.fields["#bid_start_date"]).toBe("24-12-2026");
        expect(prepared.fields["#bid_end_date"]).toBe("24-12-2026");
        expect(prepared.fields["#bno"]).toBe("");
        expect(prepared.fields["#categorybid"]).toBe("");
    });

    test("custom range keeps distinct start and end", () => {
        const prepared = simulatePrepareDateRangeSearch({
            startDisplay: "20-12-2026",
            endDisplay: "30-12-2026",
        });
        expect(prepared.fields["#bid_start_date"]).toBe("20-12-2026");
        expect(prepared.fields["#bid_end_date"]).toBe("30-12-2026");
    });
});
