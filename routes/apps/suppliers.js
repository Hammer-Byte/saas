import { t } from "elysia";
import {
    addSupplier,
    deleteSupplier,
    getSuppliers,
    sendSupplierEmail,
    updateSupplier,
} from "../../services/suppliers.js";

export default function (app) {
    return app
        .get("/", getSuppliers, {
            query: t.Object({
                category_ids: t.Optional(t.String()),
                subcategory_ids: t.Optional(t.String()),
            }),
            detail: {
                tags: ["Suppliers"],
                summary: "List suppliers",
            },
        })
        .post("/email", sendSupplierEmail, {
            body: t.Object({
                to: t.String({
                    minLength: 3,
                    maxLength: 255,
                    error: "To email is required",
                }),
                subject: t.String({
                    minLength: 1,
                    maxLength: 512,
                    error: "Subject is required",
                }),
                body: t.String({
                    minLength: 1,
                    error: "Body is required",
                }),
                supplier_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
                all: t.Optional(t.Boolean()),
            }),
            detail: {
                tags: ["Suppliers"],
                summary: "Email suppliers (BCC)",
            },
        })
        .post("/", addSupplier, {
            body: t.Object({
                name: t.Optional(t.Union([t.String({ maxLength: 255 }), t.Null()])),
                website: t.Optional(t.Union([t.String({ maxLength: 255 }), t.Null()])),
                note: t.Optional(t.Union([t.String(), t.Null()])),
                phones: t.Optional(
                    t.Array(
                        t.Object({
                            phone: t.String({ minLength: 1, maxLength: 32 }),
                            is_whatsapp: t.Optional(t.Boolean()),
                        }),
                    ),
                ),
                emails: t.Optional(
                    t.Array(
                        t.Object({
                            email: t.String({ minLength: 3, maxLength: 255 }),
                        }),
                    ),
                ),
                category_ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                subcategory_ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
            }),
            detail: {
                tags: ["Suppliers"],
                summary: "Create supplier",
            },
        })
        .patch("/", updateSupplier, {
            body: t.Object({
                id: t.Numeric({ minimum: 1 }),
                name: t.Optional(t.Union([t.String({ maxLength: 255 }), t.Null()])),
                website: t.Optional(t.Union([t.String({ maxLength: 255 }), t.Null()])),
                note: t.Optional(t.Union([t.String(), t.Null()])),
                phones: t.Optional(
                    t.Array(
                        t.Object({
                            phone: t.String({ minLength: 1, maxLength: 32 }),
                            is_whatsapp: t.Optional(t.Boolean()),
                        }),
                    ),
                ),
                emails: t.Optional(
                    t.Array(
                        t.Object({
                            email: t.String({ minLength: 3, maxLength: 255 }),
                        }),
                    ),
                ),
                category_ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                subcategory_ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
            }),
            detail: {
                tags: ["Suppliers"],
                summary: "Update supplier",
            },
        })
        .delete("/:id", deleteSupplier, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Suppliers"],
                summary: "Delete supplier",
            },
        });
}
