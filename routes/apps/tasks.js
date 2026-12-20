import { t } from "elysia";
import { TASK_PRIORITIES, TASK_STATES } from "../../constants.js";
import {
    addTask,
    bulkUpdateTaskState,
    deleteTask,
    duplicateTask,
    markTaskAssigneePaid,
    moveTaskToInvoice,
    updateTask,
    updateTaskState,
} from "../../services/tasks.js";



export default function (app) {
    return app
        .post("/", addTask, {
            body: t.Object({
                title: t.String({ minLength: 1, maxLength: 128 }),
                description: t.Optional(t.String()),
                expected_hours: t.Optional(t.Union([t.Numeric(), t.Null()])),
                actual_hours: t.Optional(t.Union([t.Numeric(), t.Null()])),
                start_at: t.Optional(t.Union([t.String(), t.Null()])),
                end_at: t.Optional(t.Union([t.String(), t.Null()])),
                state: t.Optional(t.Union([
                    t.Literal(TASK_STATES.BACKLOG),
                    t.Literal(TASK_STATES.ANALYZING),
                    t.Literal(TASK_STATES.IN_PROGRESS),
                    t.Literal(TASK_STATES.UNDER_REVIEW),
                    t.Literal(TASK_STATES.DONE),
                ])),
                priority: t.Optional(t.Union([
                    t.Literal(TASK_PRIORITIES.P1),
                    t.Literal(TASK_PRIORITIES.P2),
                    t.Literal(TASK_PRIORITIES.P3),
                    t.Literal(TASK_PRIORITIES.P4),
                    t.Literal(TASK_PRIORITIES.P5),
                ])),
                project_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                assignee_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                reviewer_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                sprint_week_start: t.Optional(t.Union([t.String(), t.Null()])),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Create a task",
            },
        })
        .patch("/", updateTask, {
            body: t.Object({
                id: t.Numeric({ minimum: 1 }),
                title: t.String({ minLength: 1, maxLength: 128 }),
                description: t.Optional(t.Union([t.String(), t.Null()])),
                expected_hours: t.Optional(t.Union([t.Numeric(), t.Null()])),
                actual_hours: t.Optional(t.Union([t.Numeric(), t.Null()])),
                start_at: t.Optional(t.Union([t.String(), t.Null()])),
                end_at: t.Optional(t.Union([t.String(), t.Null()])),
                state: t.Union([
                    t.Literal(TASK_STATES.BACKLOG),
                    t.Literal(TASK_STATES.ANALYZING),
                    t.Literal(TASK_STATES.IN_PROGRESS),
                    t.Literal(TASK_STATES.UNDER_REVIEW),
                    t.Literal(TASK_STATES.DONE),
                ]),
                priority: t.Union([
                    t.Literal(TASK_PRIORITIES.P1),
                    t.Literal(TASK_PRIORITIES.P2),
                    t.Literal(TASK_PRIORITIES.P3),
                    t.Literal(TASK_PRIORITIES.P4),
                    t.Literal(TASK_PRIORITIES.P5),
                ]),
                project_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                assignee_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                reviewer_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                sprint_week_start: t.Optional(t.Union([t.String(), t.Null()])),
                comment: t.Optional(t.Union([t.String(), t.Null()])),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Update a task",
            },
        })
        .patch("/:id/state", updateTaskState, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                state: t.Union([
                    t.Literal(TASK_STATES.BACKLOG),
                    t.Literal(TASK_STATES.ANALYZING),
                    t.Literal(TASK_STATES.IN_PROGRESS),
                    t.Literal(TASK_STATES.UNDER_REVIEW),
                    t.Literal(TASK_STATES.DONE),
                ]),
                assignee_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                reviewer_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                comment: t.Optional(t.Union([t.String(), t.Null()])),
                sprint_week_start: t.Optional(t.Union([t.String(), t.Null()])),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Update task state",
            },
        })
        .post("/bulk-state", bulkUpdateTaskState, {
            body: t.Object({
                ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
                state: t.Union([
                    t.Literal(TASK_STATES.BACKLOG),
                    t.Literal(TASK_STATES.ANALYZING),
                    t.Literal(TASK_STATES.IN_PROGRESS),
                    t.Literal(TASK_STATES.UNDER_REVIEW),
                    t.Literal(TASK_STATES.DONE),
                ]),
                assignee_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                reviewer_user_id: t.Optional(t.Union([t.Numeric({ minimum: 1 }), t.Null()])),
                comment: t.Optional(t.Union([t.String(), t.Null()])),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Bulk update task state",
            },
        })
        .post("/:id/duplicate", duplicateTask, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Duplicate a task",
            },
        })
        .patch("/:id/assignee-paid", markTaskAssigneePaid, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Mark assignee paid and create expense",
            },
        })
        .post("/:id/move-to-invoice", moveTaskToInvoice, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                customer_invoice_id: t.Numeric({ minimum: 1 }),
                item: t.String({ minLength: 1, maxLength: 128 }),
                cost: t.Numeric({ minimum: 0 }),
                quantity: t.Numeric({ exclusiveMinimum: 0 }),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Move task to a project invoice",
            },
        })
        .delete("/:id", deleteTask, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["Tasks"],
                summary: "Delete a task",
            },
        });
}
