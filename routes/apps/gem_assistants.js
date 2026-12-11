import { t } from "elysia";
import {
    addGemAssistant,
    deleteGemAssistant,
    getGemAssistant,
    listGemAssistants,
    updateGemAssistant,
} from "../../services/gem_assistants.js";

export default function (app) {
    return app
        .get("/", listGemAssistants, {
            query: t.Object({
                tender_category_id: t.Optional(t.Numeric({ minimum: 1 })),
            }),
            detail: {
                tags: ["GEM Assistants"],
                summary: "List GEM assistants",
            },
        })
        .get("/:id", getGemAssistant, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Assistants"],
                summary: "Get a GEM assistant",
            },
        })
        .post("/", addGemAssistant, {
            body: t.Object({
                name: t.String({ minLength: 1, maxLength: 255 }),
                tender_category_ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
            }),
            detail: {
                tags: ["GEM Assistants"],
                summary: "Create a GEM assistant",
            },
        })
        .patch("/:id", updateGemAssistant, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                name: t.String({ minLength: 1, maxLength: 255 }),
                tender_category_ids: t.Array(t.Numeric({ minimum: 1 }), { minItems: 1 }),
            }),
            detail: {
                tags: ["GEM Assistants"],
                summary: "Update a GEM assistant",
            },
        })
        .delete("/:id", deleteGemAssistant, {
            params: t.Object({
                id: t.Numeric({ minimum: 1 }),
            }),
            detail: {
                tags: ["GEM Assistants"],
                summary: "Delete a GEM assistant",
            },
        });
}
