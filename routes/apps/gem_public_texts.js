import { t } from "elysia";
import {
    getGemPublicTextsApi,
    updateGemPublicTextsApi,
} from "../../services/gem_public_texts.js";

const TAGS = ["GEM Public Texts"];

export default function (app) {
    return app
        .get("/", getGemPublicTextsApi, {
            detail: { tags: TAGS, summary: "Get the scope and eligibility rules texts" },
        })
        .put("/", updateGemPublicTextsApi, {
            body: t.Object({
                scope_text: t.Optional(t.String({ maxLength: 100000 })),
                rules_text: t.Optional(t.String({ maxLength: 100000 })),
            }),
            detail: { tags: TAGS, summary: "Update the scope and/or eligibility rules text" },
        });
}
