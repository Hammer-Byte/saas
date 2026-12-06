import { t } from "elysia";
import {
    addGemOutOfScopePhrase,
    deleteGemOutOfScopePhrase,
    listGemOutOfScopePhrases,
    updateGemOutOfScopePhrase,
} from "../../services/gem_out_of_scope_phrases.js";

const TAGS = ["GEM Out Of Scope Phrases"];
const phraseBody = t.Object({
    phrase: t.String({ minLength: 1, maxLength: 255, error: "Phrase is required" }),
});

export default function (app) {
    return app
        .get("/", listGemOutOfScopePhrases, {
            detail: { tags: TAGS, summary: "List out of scope phrases" },
        })
        .post("/", addGemOutOfScopePhrase, {
            body: phraseBody,
            detail: { tags: TAGS, summary: "Create out of scope phrase" },
        })
        .patch("/:id", updateGemOutOfScopePhrase, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            body: phraseBody,
            detail: { tags: TAGS, summary: "Update out of scope phrase" },
        })
        .delete("/:id", deleteGemOutOfScopePhrase, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "Delete out of scope phrase" },
        });
}
