import { t } from "elysia";
import {
    addGemTenderCategory,
    deleteGemTenderCategory,
    getGemTenderCategoryDetail,
    addGemTenderCategoryKeywords,
    deleteGemTenderCategoryKeyword,
    getGemCategoryMatchSettings,
    getGemTenderCategories,
    updateGemCategoryMatchSettings,
    updateGemTenderCategory,
} from "../../services/gem_tender_categories.js";


export default function (app) {
    return app
        .get("/", getGemTenderCategories, {
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "List HammerByte tender categories",
            },
        })
        .get("/match-settings", getGemCategoryMatchSettings, {
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Get the minimum keyword match percentage",
            },
        })
        .put("/match-settings", updateGemCategoryMatchSettings, {
            body: t.Object({
                min_percent: t.Integer({
                    minimum: 1,
                    maximum: 100,
                    error: "Minimum match must be a whole number from 1 to 100",
                }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Set the minimum keyword match percentage",
            },
        })
        .get("/:id", getGemTenderCategoryDetail, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Get HammerByte tender category detail",
            },
        })
        .post("/", addGemTenderCategory, {
            body: t.Object({
                name: t.String({
                    minLength: 1,
                    maxLength: 255,
                    error: "Category name is required",
                }),
                kind: t.Optional(t.Union([t.Literal("product"), t.Literal("service")])),
                active: t.Optional(t.Boolean()),
                quantity_applicable: t.Optional(t.Boolean()),
                quantity_min: t.Optional(t.Union([t.Number(), t.Null()])),
                quantity_max: t.Optional(t.Union([t.Number(), t.Null()])),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Create HammerByte tender category",
            },
        })
        .patch("/:id", updateGemTenderCategory, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                name: t.Optional(
                    t.String({
                        minLength: 1,
                        maxLength: 255,
                        error: "Category name is required",
                    }),
                ),
                kind: t.Optional(t.Union([t.Literal("product"), t.Literal("service")])),
                active: t.Optional(t.Boolean()),
                quantity_applicable: t.Optional(t.Boolean()),
                quantity_min: t.Optional(t.Union([t.Number(), t.Null()])),
                quantity_max: t.Optional(t.Union([t.Number(), t.Null()])),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Update HammerByte tender category",
            },
        })
        .post("/:id/keywords", addGemTenderCategoryKeywords, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                keywords: t.String({ minLength: 1, maxLength: 2000, error: "Enter at least one keyword" }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Add keywords to a category (comma / space separated)",
            },
        })
        .delete("/:id/keywords/:keyword", deleteGemTenderCategoryKeyword, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
                keyword: t.String({ minLength: 1, maxLength: 64 }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Remove a keyword from a category",
            },
        })
        .delete("/:id", deleteGemTenderCategory, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Delete HammerByte tender category",
            },
        });
}
