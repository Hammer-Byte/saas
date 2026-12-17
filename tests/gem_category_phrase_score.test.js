import { describe, expect, test } from "bun:test";
import { pickWinningCategoryByPhrases } from "../libs/gem_in_scope.js";

describe("pickWinningCategoryByPhrases", () => {
    const categories = [
        {
            id: 1,
            name: "Beds",
            quantity_applicable: false,
            phrases: [{ phrase: "patient bed" }, { phrase: "hospital bed" }],
        },
        {
            id: 2,
            name: "Tables",
            quantity_applicable: true,
            quantity_min: 1,
            quantity_max: 5,
            phrases: [{ phrase: "operating table" }, { phrase: "patient bed" }],
        },
        {
            id: 3,
            name: "Generic",
            quantity_applicable: false,
            phrases: [{ phrase: "bed" }],
        },
    ];

    test("picks highest hit count", () => {
        const win = pickWinningCategoryByPhrases({
            pdfText: "Supply of Patient Bed and Hospital Bed for ward",
            categories,
            quantity: 10,
        });
        expect(win?.categoryId).toBe(1);
        expect(win?.hitCount).toBe(2);
    });

    test("excludes category failing quantity gate", () => {
        const win = pickWinningCategoryByPhrases({
            pdfText: "Operating Table and Patient Bed",
            categories,
            quantity: 20,
        });
        // Tables excluded (qty 20 > 5); Beds gets patient bed only
        expect(win?.categoryId).toBe(1);
    });

    test("quantity gate allows competing category", () => {
        const win = pickWinningCategoryByPhrases({
            pdfText: "Operating Table and Patient Bed",
            categories,
            quantity: 3,
        });
        expect(win?.categoryId).toBe(2);
        expect(win?.hitCount).toBe(2);
    });

    test("tie-break prefers longer matched phrases", () => {
        const win = pickWinningCategoryByPhrases({
            pdfText: "hospital bed only",
            categories: [
                { id: 10, phrases: [{ phrase: "bed" }] },
                { id: 11, phrases: [{ phrase: "hospital bed" }] },
            ],
        });
        expect(win?.categoryId).toBe(11);
    });

    test("returns null when no phrase matches (no default category)", () => {
        const win = pickWinningCategoryByPhrases({
            pdfText: "office chairs and desks only",
            categories,
            quantity: 2,
        });
        expect(win).toBeNull();
    });

    test("returns null for empty text", () => {
        expect(
            pickWinningCategoryByPhrases({
                pdfText: "",
                categories,
            }),
        ).toBeNull();
    });
});
