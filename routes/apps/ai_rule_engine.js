import { t } from "elysia";
import {
    addAiRule,
    addAiRuleTab,
    deleteAiRule,
    deleteAiRuleTab,
    getAiRule,
    listAiRules,
    listAiRuleTabs,
    updateAiRule,
    updateAiRuleTab,
} from "../../services/ai_rule_engine.js";

export default function (app) {
    return app
        .group("/tabs", (tabs) =>
            tabs
                .get("/", listAiRuleTabs, {
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "List AI rule tabs",
                    },
                })
                .post("/", addAiRuleTab, {
                    body: t.Object({
                        name: t.String({ minLength: 1, maxLength: 128 }),
                        slug: t.Optional(t.String({ maxLength: 64 })),
                        sort_order: t.Optional(t.Numeric()),
                    }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "Create an AI rule tab",
                    },
                })
                .patch("/:id", updateAiRuleTab, {
                    params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
                    body: t.Object({
                        name: t.String({ minLength: 1, maxLength: 128 }),
                        slug: t.Optional(t.String({ maxLength: 64 })),
                        sort_order: t.Optional(t.Numeric()),
                    }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "Update an AI rule tab",
                    },
                })
                .delete("/:id", deleteAiRuleTab, {
                    params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "Delete an AI rule tab",
                    },
                }),
        )
        .group("/rules", (rules) =>
            rules
                .get("/", listAiRules, {
                    query: t.Object({
                        tab_id: t.Optional(t.Numeric({ minimum: 1 })),
                    }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "List AI rules (optional tab_id filter)",
                    },
                })
                .get("/:id", getAiRule, {
                    params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "Get an AI rule",
                    },
                })
                .post("/", addAiRule, {
                    body: t.Object({
                        tab_id: t.Numeric({ minimum: 1 }),
                        title: t.String({ minLength: 1, maxLength: 255 }),
                        body: t.Optional(t.String({ maxLength: 100000 })),
                    }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "Create an AI rule",
                    },
                })
                .patch("/:id", updateAiRule, {
                    params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
                    body: t.Object({
                        tab_id: t.Optional(t.Numeric({ minimum: 1 })),
                        title: t.String({ minLength: 1, maxLength: 255 }),
                        body: t.Optional(t.String({ maxLength: 100000 })),
                    }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "Update an AI rule",
                    },
                })
                .delete("/:id", deleteAiRule, {
                    params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
                    detail: {
                        tags: ["AI Rule Engine"],
                        summary: "Delete an AI rule",
                    },
                }),
        );
}
