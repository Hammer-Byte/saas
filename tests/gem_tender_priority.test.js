import { describe, expect, test } from "bun:test";
import {
    computeGemTenderPriority,
    tenderMentionsGujarat,
} from "../libs/gem_tender_priority.js";

const NOW = new Date("2026-12-20T00:00:00+05:30");

function tender(overrides = {}) {
    return {
        eligible: 0,
        probably_eligible: 0,
        requires_review: 0,
        in_scope: 0,
        end_date_time: "2026-12-21 00:00:00",
        location: "",
        extracted_text: "",
        ...overrides,
    };
}

describe("computeGemTenderPriority", () => {
    test("eligible ending within 48 hours is P1", () => {
        expect(
            computeGemTenderPriority(
                tender({ eligible: 1, end_date_time: "2026-12-21 12:00:00" }),
                NOW,
            ),
        ).toBe("p1");
    });

    test("probably eligible ending within 48 hours is P2", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    probably_eligible: 1,
                    end_date_time: "2026-12-21 23:00:00",
                }),
                NOW,
            ),
        ).toBe("p2");
    });

    test("P1 wins over Gujarat P3", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    eligible: 1,
                    end_date_time: "2026-12-20 18:00:00",
                    location: "Ahmedabad, Gujarat",
                }),
                NOW,
            ),
        ).toBe("p1");
    });

    test("Gujarat city keyword is P3 even when eligibility is in scope", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    in_scope: 1,
                    end_date_time: "2026-12-25 00:00:00",
                    extracted_text: "Supply of chairs for Surat Municipal Corporation",
                }),
                NOW,
            ),
        ).toBe("p3");
    });

    test("Gujarat P3 wins over this-week P4", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    requires_review: 1,
                    end_date_time: "2026-12-24 00:00:00",
                    organization: "Vadodara Municipal Corporation",
                }),
                NOW,
            ),
        ).toBe("p3");
    });

    test("eligible ending within 7 days after 48 hours is P4", () => {
        expect(
            computeGemTenderPriority(
                tender({ eligible: 1, end_date_time: "2026-12-24 00:00:00" }),
                NOW,
            ),
        ).toBe("p4");
    });

    test("probably eligible ending within 7 days after 48 hours is P4", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    probably_eligible: 1,
                    end_date_time: "2026-12-24 00:00:00",
                }),
                NOW,
            ),
        ).toBe("p4");
    });

    test("requires review ending within 7 days is P4", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    requires_review: 1,
                    end_date_time: "2026-12-26 00:00:00",
                }),
                NOW,
            ),
        ).toBe("p4");
    });

    test("in scope ending within 48 hours without Gujarat stays P5", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    in_scope: 1,
                    end_date_time: "2026-12-20 12:00:00",
                    location: "Pune, Maharashtra",
                }),
                NOW,
            ),
        ).toBe("p5");
    });

    test("past-due eligible tender is P5", () => {
        expect(
            computeGemTenderPriority(
                tender({ eligible: 1, end_date_time: "2026-12-19 23:00:00" }),
                NOW,
            ),
        ).toBe("p5");
    });

    test("missing end date is P5 even with Gujarat text", () => {
        expect(
            computeGemTenderPriority(
                tender({
                    eligible: 1,
                    end_date_time: null,
                    location: "Rajkot",
                }),
                NOW,
            ),
        ).toBe("p5");
    });

    test("eligible beyond 7 days without Gujarat is P5", () => {
        expect(
            computeGemTenderPriority(
                tender({ eligible: 1, end_date_time: "2026-12-28 01:00:00" }),
                NOW,
            ),
        ).toBe("p5");
    });
});

describe("tenderMentionsGujarat", () => {
    test("matches Gujrat spelling and Ahmadabad alias", () => {
        expect(tenderMentionsGujarat({ location: "Site in Gujrat" })).toBe(true);
        expect(tenderMentionsGujarat({ extracted_text: "Ahmadabad buyer office" })).toBe(
            true,
        );
    });

    test("does not match a city name inside another word", () => {
        expect(tenderMentionsGujarat({ extracted_text: "unattended delivery" })).toBe(
            false,
        );
    });
});
