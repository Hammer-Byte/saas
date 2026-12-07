import { t } from "elysia";
import {
    addGemInScopePhrase,
    deleteGemInScopePhrase,
    listGemInScopePhrases,
    updateGemInScopePhrase,
} from "../../services/gem_in_scope_phrases.js";

const TAGS = ["GEM In Scope Phrases"];
const phraseBody = t.Object({
    phrase: t.String({ minLength: 1, maxLength: 255, error: "Phrase is required" }),
});

export default function (app) {
    return app
        .get("/", listGemInScopePhrases, {
            detail: { tags: TAGS, summary: "List in scope phrases" },
        })
        .post("/", addGemInScopePhrase, {
            body: phraseBody,
            detail: { tags: TAGS, summary: "Create in scope phrase" },
        })
        .patch("/:id", updateGemInScopePhrase, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            body: phraseBody,
            detail: { tags: TAGS, summary: "Update in scope phrase" },
        })
        .delete("/:id", deleteGemInScopePhrase, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "Delete in scope phrase" },
        });
}
