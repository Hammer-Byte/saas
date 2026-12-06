import { t } from "elysia";
import {
    getGemTenderScanRun,
    listGemTenderScanRuns,
    stopGemTenderScanRun,
} from "../../services/gem_tender_scan_runs.js";

const TAGS = ["GEM Scan Runs"];
const idParams = t.Object({ id: t.Numeric({ minimum: 1 }) });

export default function (app) {
    return app
        .get("/", listGemTenderScanRuns, {
            detail: { tags: TAGS, summary: "List GEM scan runs (history)" },
        })
        .get("/:id", getGemTenderScanRun, {
            params: idParams,
            detail: { tags: TAGS, summary: "One scan run with per-search results" },
        })
        .post("/:id/stop", stopGemTenderScanRun, {
            params: idParams,
            detail: { tags: TAGS, summary: "Stop a queued or running GEM scan" },
        });
}
