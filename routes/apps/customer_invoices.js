import { t } from "elysia";
import {
    addCustomerInvoice,
    addCustomerInvoiceServiceUsage,
    deleteCustomerInvoice,
    getCustomerInvoiceServiceUsage,
    getCustomerInvoicePdf,
    addCustomerInvoiceReminder,
    updateCustomerInvoice,
} from "../../services/customer_invoices.js";

export default function (app) {
    return app
        .post("/", addCustomerInvoice, {
            body: t.Object({
                customer_id: t.Numeric({ minimum: 1 }),
                project_id: t.Numeric({ minimum: 1 }),
                due_date: t.String({
                    pattern: "^\\d{4}-\\d{2}-\\d{2}$",
                    error: "Due date is required",
                }),
                items: t.Array(
                    t.Object({
                        item: t.String({
                            minLength: 1,
                            maxLength: 128,
                            error: "Item is required",
                        }),
                        cost: t.Numeric({ minimum: 0 }),
                        quantity: t.Numeric({ exclusiveMinimum: 0 }),
                    }),
                    { minItems: 1 },
                ),
            }),
            detail: {
                tags: ["Customer Invoices"],
                summary: "Create customer invoice with items",
            },
        })
        .get("/:id/pdf", getCustomerInvoicePdf, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Customer Invoices"],
                summary: "Download customer invoice PDF",
            },
        })
        .post("/:id/reminder", addCustomerInvoiceReminder, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                emails: t.Array(t.String({ format: "email", maxLength: 255 }), {
                    minItems: 1,
                }),
                subject: t.String({ minLength: 1, maxLength: 512 }),
                body: t.String({ minLength: 1 }),
            }),
            detail: {
                tags: ["Customer Invoices"],
                summary: "Send invoice reminder emails with PDF attached",
            },
        })
        .get("/:id/service-usage", getCustomerInvoiceServiceUsage, {
            params: t.Object({
                id: t.Numeric(),
            }),
            query: t.Object({
                start_date: t.String({
                    pattern: "^\\d{4}-\\d{2}-\\d{2}$",
                    error: "Start date is required",
                }),
                end_date: t.String({
                    pattern: "^\\d{4}-\\d{2}-\\d{2}$",
                    error: "End date is required",
                }),
            }),
            detail: {
                tags: ["Customer Invoices"],
                summary: "Preview project service usage for a date range",
            },
        })
        .post("/:id/service-usage", addCustomerInvoiceServiceUsage, {
            params: t.Object({
                id: t.Numeric(),
            }),
            body: t.Object({
                start_date: t.String({
                    pattern: "^\\d{4}-\\d{2}-\\d{2}$",
                    error: "Start date is required",
                }),
                end_date: t.String({
                    pattern: "^\\d{4}-\\d{2}-\\d{2}$",
                    error: "End date is required",
                }),
            }),
            detail: {
                tags: ["Customer Invoices"],
                summary: "Add project service usage for a date range to a proforma",
            },
        })
        .patch("/", updateCustomerInvoice, {
            body: t.Object({
                id: t.Numeric({ minimum: 1 }),
                due_date: t.String({
                    pattern: "^\\d{4}-\\d{2}-\\d{2}$",
                    error: "Due date is required",
                }),
            }),
            detail: {
                tags: ["Customer Invoices"],
                summary: "Update customer invoice due date",
            },
        })
        .delete("/:id", deleteCustomerInvoice, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Customer Invoices"],
                summary: "Delete customer invoice",
            },
        });
}
