import { t } from "elysia";
import {
    addGemInScopePhrase,
    deleteGemInScopePhrase,
    getGemInScopePhrases,
    updateGemInScopePhrase,
} from "../../services/gem_in_scope_phrases.js";

const TAGS = ["GEM In Scope Phrases"];

export default function (app) {
    return app
        .get("/", getGemInScopePhrases, {
            detail: { tags: TAGS, summary: "List in scope phrases" },
        })
        .post("/", addGemInScopePhrase, {
            body: t.Object({
                phrase: t.String({ minLength: 1, maxLength: 255, error: "Phrase is required" }),
            }),
            detail: { tags: TAGS, summary: "Create in scope phrase" },
        })
        .patch("/:id", updateGemInScopePhrase, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            body: t.Object({
                phrase: t.String({ minLength: 1, maxLength: 255, error: "Phrase is required" }),
            }),
            detail: { tags: TAGS, summary: "Update in scope phrase" },
        })
        .delete("/:id", deleteGemInScopePhrase, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "Delete in scope phrase" },
        });
}
