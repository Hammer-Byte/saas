import { t } from "elysia";
import {
    getGemTenderScanRun,
    getGemTenderScanRuns,
    retryGemTenderScanRun,
    stopGemTenderScanRun,
    stopGemTenderScanRuns,
} from "../../services/gem_tender_scan_runs.js";

const TAGS = ["GEM Scan Runs"];

export default function (app) {
    return app
        .get("/", getGemTenderScanRuns, {
            detail: { tags: TAGS, summary: "List GEM scan runs (history)" },
        })
        .get("/:id", getGemTenderScanRun, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "One scan run with per-search results" },
        })
        .post("/stop", stopGemTenderScanRuns, {
            body: t.Object({ ids: t.Array(t.Integer({ minimum: 1 }), { minItems: 1, maxItems: 200 }) }),
            detail: { tags: TAGS, summary: "Stop several queued or running GEM scans at once" },
        })
        .post("/:id/stop", stopGemTenderScanRun, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "Stop a queued or running GEM scan" },
        })
        .post("/:id/retry", retryGemTenderScanRun, {
            params: t.Object({ id: t.Numeric({ minimum: 1 }) }),
            detail: { tags: TAGS, summary: "Run a failed or stopped GEM keyword scan again" },
        });
}
