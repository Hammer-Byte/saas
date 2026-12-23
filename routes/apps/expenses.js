import { t } from "elysia";
import { addExpense, deleteExpense, updateExpense } from "../../services/expenses.js";

const expenseBody = {
    title: t.String({
        minLength: 1,
        maxLength: 128,
        error: "Title is required",
    }),
    description: t.Optional(t.Union([t.String({ maxLength: 512 }), t.Literal(""), t.Null()])),
    amount: t.Union([t.Numeric({ minimum: 0 }), t.String({ minLength: 1 })]),
    expense_date: t.String({
        minLength: 10,
        maxLength: 10,
        error: "Date is required",
    }),
    loaned: t.Optional(t.Union([t.Boolean(), t.String(), t.Literal("1"), t.Literal("0")])),
    non_gst_purchase: t.Optional(
        t.Union([t.Boolean(), t.String(), t.Literal("1"), t.Literal("0")]),
    ),
    project_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Literal("")])),
    file: t.Optional(t.File()),
};

export default function (app) {
    return app
        .post("/", addExpense, {
            body: t.Object(expenseBody),
            detail: {
                tags: ["Expenses"],
                summary: "Create expense",
            },
        })
        .patch("/", updateExpense, {
            body: t.Object({
                id: t.Union([t.Numeric({ minimum: 1 }), t.String({ minLength: 1 })]),
                ...expenseBody,
            }),
            detail: {
                tags: ["Expenses"],
                summary: "Update expense",
            },
        })
        .delete("/:id", deleteExpense, {
            params: t.Object({
                id: t.Numeric(),
            }),
            detail: {
                tags: ["Expenses"],
                summary: "Delete expense",
            },
        });
}