import { t } from "elysia";
import { addGemTenderAiAnalysis, getGemTenderAiAnalysisPreview } from "../../services/gem_tender_ai_analysis.js";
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
        .get("/tenders/:id/preview", getGemTenderAiAnalysisPreview, {
            params: t.Object({ id: t.Numeric() }),
            detail: { tags: TAGS, summary: "Get prompts that would be sent for AI analysis (no AI call)" },
        })
        .post("/tenders/:id", addGemTenderAiAnalysis, {
            params: t.Object({ id: t.Numeric() }),
            body: t.Optional(t.Object({
                system_prompt: t.Optional(t.String()),
                user_prompt: t.Optional(t.String()),
            })),
            detail: { tags: TAGS, summary: "Run AI analysis for one tender now" },
        })
        .put("/settings", updateGemAiAnalysisSettings, {
            body: t.Object({
                enabled: t.Boolean(),
                apply_action: t.Boolean(),
                batch_size: t.Integer({ minimum: 1, maximum: 100 }),
                untouched: t.Union([t.Literal("yes"), t.Literal("no"), t.Literal("any")]),
                unassigned: t.Union([t.Literal("yes"), t.Literal("no"), t.Literal("any")]),
                ends_from_days: t.Integer({ minimum: 0, maximum: 365 }),
                ends_within_days: t.Integer({ minimum: 1, maximum: 365 }),
            }),
            detail: { tags: TAGS, summary: "Update hourly AI analysis batch settings" },
        });
}
