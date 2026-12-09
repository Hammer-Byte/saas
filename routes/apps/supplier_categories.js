import { t } from "elysia";
import {
    addSupplierCategory,
    deleteSupplierCategory,
    listSupplierCategories,
    updateSupplierCategory,
} from "../../services/supplier_categories.js";

export default function (app) {
    return app
        .get("/", listSupplierCategories, {
            detail: {
                tags: ["Supplier Categories"],
                summary: "List supplier categories and subcategories",
            },
        })
        .post("/", addSupplierCategory, {
            body: t.Object({
                name: t.String({
                    minLength: 1,
                    maxLength: 255,
                    error: "Category name is required",
                }),
            }),
            detail: {
                tags: ["Supplier Categories"],
                summary: "Create supplier category",
            },
        })
        .patch("/:id", updateSupplierCategory, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                name: t.String({
                    minLength: 1,
                    maxLength: 255,
                    error: "Category name is required",
                }),
            }),
            detail: {
                tags: ["Supplier Categories"],
                summary: "Update supplier category",
            },
        })
        .delete("/:id", deleteSupplierCategory, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Supplier Categories"],
                summary: "Delete supplier category",
            },
        });
}
