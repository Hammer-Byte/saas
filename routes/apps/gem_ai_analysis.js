import { t } from "elysia";
import {
    getGemAiAnalysisSettings,
    updateGemAiAnalysisSettings,
} from "../../services/gem_ai_analysis.js";

const TAGS = ["GEM AI Analysis"];

export default function (app) {
    return app
        .get("/settings", getGemAiAnalysisSettings, {
            detail: { tags: TAGS, summary: "Hourly AI analysis batch settings" },
        })
        .put("/settings", updateGemAiAnalysisSettings, {
            body: t.Object({
                enabled: t.Boolean(),
                batch_size: t.Integer({ minimum: 1, maximum: 100 }),
                untouched: t.Union([t.Literal("yes"), t.Literal("no"), t.Literal("any")]),
                unassigned: t.Union([t.Literal("yes"), t.Literal("no"), t.Literal("any")]),
                ends_from_days: t.Integer({ minimum: 0, maximum: 365 }),
                ends_within_days: t.Integer({ minimum: 1, maximum: 365 }),
            }),
            detail: { tags: TAGS, summary: "Update hourly AI analysis batch settings" },
        });
}
