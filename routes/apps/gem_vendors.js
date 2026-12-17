import { t } from "elysia";
import {
    addGemVendor,
    addGemVendorProductPhrase,
    deleteGemVendor,
    getGemVendor,
    listGemVendorProductPhrases,
    listGemVendors,
    removeGemVendorProductPhrase,
    setCategoryVendors,
    setVendorCategories,
    updateGemVendor,
} from "../../services/gem_vendors.js";

export default function (app) {
    return app
        .get("/", listGemVendors, {
            query: t.Object({
                tender_category_id: t.Optional(t.Numeric({ minimum: 1 })),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "List GEM vendors",
            },
        })
        .patch("/by-category/:tenderCategoryId", setCategoryVendors, {
            params: t.Object({
                tenderCategoryId: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                vendor_ids: t.Array(t.Numeric({ minimum: 1 })),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Replace vendors mapped to a tender category",
            },
        })
        .patch("/:id/categories", setVendorCategories, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                tender_category_ids: t.Array(t.Numeric({ minimum: 1 })),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Replace categories mapped to a GEM vendor",
            },
        })
        .get("/:id", getGemVendor, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Get a GEM vendor",
            },
        })
        .get("/:id/product-phrases", listGemVendorProductPhrases, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "List product phrases for a GEM vendor",
            },
        })
        .post("/:id/product-phrases", addGemVendorProductPhrase, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                phrase: t.String({ minLength: 1, maxLength: 255 }),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Add a product phrase to a GEM vendor",
            },
        })
        .delete("/:id/product-phrases/:phraseId", removeGemVendorProductPhrase, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
                phraseId: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Remove a product phrase from a GEM vendor",
            },
        })
        .post("/", addGemVendor, {
            body: t.Object({
                name: t.String({ minLength: 1, maxLength: 255 }),
                website: t.Optional(t.String({ maxLength: 512 })),
                description: t.Optional(t.String({ maxLength: 5000 })),
                active: t.Optional(t.Boolean()),
                pending_action: t.Optional(t.String({ maxLength: 5000 })),
                emails: t.Array(t.String({ minLength: 1, maxLength: 255 }), { minItems: 1 }),
                phones: t.Array(
                    t.Object({
                        number: t.String({ minLength: 1, maxLength: 64 }),
                        whatsapp: t.Optional(t.Boolean()),
                    }),
                    { minItems: 1 },
                ),
                tender_category_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Create a GEM vendor",
            },
        })
        .patch("/:id", updateGemVendor, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                name: t.String({ minLength: 1, maxLength: 255 }),
                website: t.Optional(t.String({ maxLength: 512 })),
                description: t.Optional(t.String({ maxLength: 5000 })),
                active: t.Optional(t.Boolean()),
                pending_action: t.Optional(t.String({ maxLength: 5000 })),
                emails: t.Array(t.String({ minLength: 1, maxLength: 255 }), { minItems: 1 }),
                phones: t.Array(
                    t.Object({
                        number: t.String({ minLength: 1, maxLength: 64 }),
                        whatsapp: t.Optional(t.Boolean()),
                    }),
                    { minItems: 1 },
                ),
                tender_category_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Update a GEM vendor",
            },
        })
        .delete("/:id", deleteGemVendor, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Delete a GEM vendor",
            },
        });
}
