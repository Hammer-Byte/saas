import { t } from "elysia";
import {
    addGemAssistant,
    deleteGemAssistant,
    getGemAssistant,
    listGemAssistants,
    setCategoryAssistants,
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
        .patch("/by-category/:tenderCategoryId", setCategoryAssistants, {
            params: t.Object({
                tenderCategoryId: t.Numeric({ minimum: 1 }),
            }),
            body: t.Object({
                assistant_ids: t.Array(t.Numeric({ minimum: 1 })),
            }),
            detail: {
                tags: ["GEM Assistants"],
                summary: "Replace assistants mapped to a tender category",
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
                tender_category_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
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
                tender_category_ids: t.Optional(t.Array(t.Numeric({ minimum: 1 }))),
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
