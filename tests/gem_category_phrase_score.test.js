import { describe, expect, test } from "bun:test";
import {
    pickTopCategoriesByPhrases,
    pickWinningCategoryByPhrases,
} from "../libs/gem_in_scope.js";
import { gemTenderTypeFlagsFromCategoryKinds } from "../constants.js";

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

describe("pickTopCategoriesByPhrases", () => {
    test("returns ranked matches up to the limit", () => {
        const ranked = pickTopCategoriesByPhrases({
            pdfText: "hospital bed and operating table",
            categories: [
                { id: 1, kind: "product", phrases: [{ phrase: "hospital bed" }] },
                { id: 2, kind: "service", phrases: [{ phrase: "operating table" }] },
                { id: 3, kind: "product", phrases: [{ phrase: "office chair" }] },
            ],
            limit: 10,
        });
        expect(ranked.map((row) => row.categoryId)).toEqual([2, 1]);
    });

    test("caps at 10 categories", () => {
        const many = Array.from({ length: 12 }, (_, index) => ({
            id: index + 1,
            kind: "product",
            phrases: [{ phrase: "widget" }],
        }));
        const ranked = pickTopCategoriesByPhrases({
            pdfText: "widget supply",
            categories: many,
            limit: 10,
        });
        expect(ranked).toHaveLength(10);
        expect(ranked[0].categoryId).toBe(1);
        expect(ranked[9].categoryId).toBe(10);
    });
});

describe("gemTenderTypeFlagsFromCategoryKinds", () => {
    test("unions product and service kinds", () => {
        expect(gemTenderTypeFlagsFromCategoryKinds(["product", "service"])).toEqual({
            is_product: true,
            is_service: true,
        });
        expect(gemTenderTypeFlagsFromCategoryKinds(["product", "product"])).toEqual({
            is_product: true,
            is_service: false,
        });
        expect(gemTenderTypeFlagsFromCategoryKinds(["service"])).toEqual({
            is_product: false,
            is_service: true,
        });
        expect(gemTenderTypeFlagsFromCategoryKinds([])).toEqual({
            is_product: false,
            is_service: false,
        });
    });
});
