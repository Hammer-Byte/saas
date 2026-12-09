import { t } from "elysia";
import {
    addSupplierSubcategory,
    deleteSupplierSubcategory,
    updateSupplierSubcategory,
} from "../../services/supplier_categories.js";

export default function (app) {
    return app
        .post("/", addSupplierSubcategory, {
            body: t.Object({
                category_id: t.Numeric({ minimum: 1 }),
                name: t.String({
                    minLength: 1,
                    maxLength: 255,
                    error: "Subcategory name is required",
                }),
            }),
            detail: {
                tags: ["Supplier Subcategories"],
                summary: "Create supplier subcategory",
            },
        })
        .patch("/:id", updateSupplierSubcategory, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                category_id: t.Numeric({ minimum: 1 }),
                name: t.String({
                    minLength: 1,
                    maxLength: 255,
                    error: "Subcategory name is required",
                }),
            }),
            detail: {
                tags: ["Supplier Subcategories"],
                summary: "Update supplier subcategory",
            },
        })
        .delete("/:id", deleteSupplierSubcategory, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Supplier Subcategories"],
                summary: "Delete supplier subcategory",
            },
        });
}
