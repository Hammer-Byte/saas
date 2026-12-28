import { t } from "elysia";
import {
    claimGemAgentRun,
    finishGemAgentRun,
    updateGemAgentRunProgress,
} from "../../services/gem_agent.js";

const TAGS = ["GEM Agent"];

export default function (app) {
    return app
        .post("/claim", claimGemAgentRun, {
            detail: { tags: TAGS, summary: "The agent carries on with a scan that lost its agent, else takes the oldest queued GeM scan (run: null when none)" },
        })
        .post("/runs/:id/progress", updateGemAgentRunProgress, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            body: t.Object({
                total: t.Integer({ minimum: 0 }),
                processed: t.Integer({ minimum: 0 }),
                row: t.Optional(
                    t.Object({
                        page: t.Optional(t.Integer({ minimum: 0 })),
                        tender_id: t.Optional(t.String({ maxLength: 64 })),
                        kind: t.Union([t.Literal("ra"), t.Literal("skipped"), t.Literal("failed"), t.Literal("existing")]),
                        note: t.Optional(t.String({ maxLength: 300 })),
                    }),
                ),
            }),
            detail: { tags: TAGS, summary: "Agent heartbeat with total / processed counts; replies whether the user pressed Stop" },
        })
        .post("/runs/:id/finish", finishGemAgentRun, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            body: t.Object({
                error: t.Optional(t.String({ maxLength: 500 })),
                stopped: t.Optional(t.Boolean()),
                released: t.Optional(t.Boolean()),
            }),
            detail: { tags: TAGS, summary: "The agent ends its scan (the server sets the final status from total / processed) or lets go of it (released: the scan waits for an agent)" },
        });
}
