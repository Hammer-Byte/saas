import { t } from "elysia";
import {
    getGemScanAutoSettings,
    startGemScannerScan,
    updateGemScanAutoSettings,
} from "../../services/gem_scanner.js";

const TAGS = ["GEM Scanner"];

export default function (app) {
    return app
        .post("/scan", startGemScannerScan, {
            body: t.Object({
                start: t.Optional(t.String({ minLength: 10, maxLength: 10 })),
                end: t.Optional(t.String({ minLength: 10, maxLength: 10 })),
                run_as_user_id: t.Optional(t.Integer({ minimum: 1 })),
                category_ids: t.Optional(t.Array(t.Integer({ minimum: 1 }), { maxItems: 500 })),
            }),
            detail: {
                tags: TAGS,
                summary:
                    "Start a queued GeM advance-search scan for Bid End Date From/To range (default today+10 IST)",
            },
        })
        .get("/auto-scan", getGemScanAutoSettings, {
            detail: { tags: TAGS, summary: "Automatic scan schedule" },
        })
        .put("/auto-scan", updateGemScanAutoSettings, {
            body: t.Object({
                enabled: t.Boolean(),
                interval_hours: t.Integer({ minimum: 1, maximum: 336 }),
                run_as_user_id: t.Optional(t.Integer({ minimum: 1 })),
                parallel_browsers: t.Optional(t.Integer({ minimum: 1, maximum: 10 })),
            }),
            detail: { tags: TAGS, summary: "Switch the automatic scan on/off and set its interval in hours" },
        });
}
