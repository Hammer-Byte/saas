import { t } from "elysia";
import {
    addGemAiRule,
    deleteGemAiRule,
    getGemAiRule,
    listGemAiRules,
    updateGemAiRule,
} from "../../services/gem_ai_rules.js";

export default function (app) {
    return app
        .get("/", listGemAiRules, {
            detail: {
                tags: ["GEM AI Rules"],
                summary: "List AI rules",
            },
        })
        .get("/:id", getGemAiRule, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM AI Rules"],
                summary: "Get an AI rule",
            },
        })
        .post("/", addGemAiRule, {
            body: t.Object({
                title: t.String({ minLength: 1, maxLength: 255 }),
                body: t.Optional(t.String({ maxLength: 100000 })),
            }),
            detail: {
                tags: ["GEM AI Rules"],
                summary: "Create an AI rule",
            },
        })
        .patch("/:id", updateGemAiRule, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                title: t.String({ minLength: 1, maxLength: 255 }),
                body: t.Optional(t.String({ maxLength: 100000 })),
            }),
            detail: {
                tags: ["GEM AI Rules"],
                summary: "Update an AI rule",
            },
        })
        .delete("/:id", deleteGemAiRule, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM AI Rules"],
                summary: "Delete an AI rule",
            },
        });
}
