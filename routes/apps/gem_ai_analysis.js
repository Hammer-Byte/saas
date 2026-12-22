import { t } from "elysia";
import { addGemTenderAiAnalysis, getGemTenderAiAnalysisPreview } from "../../services/gem_tender_ai_analysis.js";
import { startGemAiAnalysisScan } from "../../services/gem_ai_scan.js";
import {
    getGemAiAnalysisSettings,
    updateGemAiAnalysisSettings,
} from "../../services/gem_ai_analysis.js";

const TAGS = ["GEM AI Analysis"];

export default function (app) {
    return app
        .get("/settings", getGemAiAnalysisSettings, {
            detail: { tags: TAGS, summary: "AI analysis scan settings" },
        })
        .get("/tenders/:id/preview", getGemTenderAiAnalysisPreview, {
            params: t.Object({ id: t.Numeric() }),
            detail: { tags: TAGS, summary: "Get the prompt template and the tender texts that fill it (no AI call)" },
        })
        .post("/tenders/:id", addGemTenderAiAnalysis, {
            params: t.Object({ id: t.Numeric() }),
            body: t.Optional(t.Object({
                prompt_template: t.Optional(t.String({ maxLength: 100000 })),
            })),
            detail: { tags: TAGS, summary: "Run AI analysis for one tender now" },
        })
        .post("/scan", startGemAiAnalysisScan, {
            body: t.Object({
                date_from: t.String({ minLength: 10, maxLength: 10 }),
                date_to: t.String({ minLength: 10, maxLength: 10 }),
                count: t.Integer({ minimum: 1, maximum: 2000 }),
                tender_category_ids: t.Optional(t.Array(t.Integer({ minimum: 1 }), { maxItems: 500 })),
            }),
            detail: { tags: TAGS, summary: "Start an AI analysis scan for tenders ending in a date range" },
        })
        .put("/settings", updateGemAiAnalysisSettings, {
            body: t.Object({
                batch_size: t.Integer({ minimum: 1, maximum: 2000 }),
                parallel_count: t.Integer({ minimum: 1, maximum: 20 }),
                prompt_template: t.String({ minLength: 1, maxLength: 100000 }),
            }),
            detail: { tags: TAGS, summary: "Update AI analysis scan settings" },
        });
}
