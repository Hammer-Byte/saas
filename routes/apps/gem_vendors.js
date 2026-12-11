import { t } from "elysia";
import {
    addGemVendor,
    deleteGemVendor,
    getGemVendor,
    listGemVendors,
    setCategoryVendors,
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
        .get("/:id", getGemVendor, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Vendors"],
                summary: "Get a GEM vendor",
            },
        })
        .post("/", addGemVendor, {
            body: t.Object({
                name: t.String({ minLength: 1, maxLength: 255 }),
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
