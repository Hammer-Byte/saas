import { t } from "elysia";
import {
    addGemTenderCategory,
    deleteGemTenderCategory,
    getGemTenderCategoryDetail,
    linkCategoryPhrase,
    getGemTenderCategories,
    unlinkCategoryPhrase,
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
                quantity_applicable: t.Optional(t.Boolean()),
                quantity_min: t.Optional(t.Union([t.Number(), t.Null()])),
                quantity_max: t.Optional(t.Union([t.Number(), t.Null()])),
                phrase_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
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
                phrase_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Update HammerByte tender category",
            },
        })
        .post("/:id/phrases", linkCategoryPhrase, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                phrase_id: t.Optional(t.Numeric({ minimum: 1 })),
                phrase: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Link or create an in-scope phrase on a category",
            },
        })
        .delete("/:id/phrases/:phraseId", unlinkCategoryPhrase, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
                phraseId: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Tender Categories"],
                summary: "Unlink an in-scope phrase from a category",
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
