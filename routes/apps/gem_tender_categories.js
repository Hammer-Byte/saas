import { t } from "elysia";
import {
    addGemTenderCategory,
    deleteGemTenderCategory,
    getGemTenderCategoryDetail,
    addGemTenderCategorySearchKeywords,
    deleteGemTenderCategorySearchKeyword,
    getGemTenderCategories,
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
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Update HammerByte tender category",
            },
        })
        .post("/:id/search-keywords", addGemTenderCategorySearchKeywords, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                keywords: t.String({ minLength: 1, maxLength: 4000, error: "Enter at least one search keyword" }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Add search keywords to a category (comma / new line separated, multi-word allowed)",
            },
        })
        .delete("/:id/search-keywords/:keyword", deleteGemTenderCategorySearchKeyword, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
                keyword: t.String({ minLength: 1, maxLength: 255 }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Remove a search keyword from a category",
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
