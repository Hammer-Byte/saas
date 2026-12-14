import { t } from "elysia";
import { startGemScannerScan } from "../../services/gem_scanner.js";

export default function (app) {
    return app.post("/scan", startGemScannerScan, {
        body: t.Object({
            start: t.Optional(t.String({ minLength: 10, maxLength: 10 })),
            end: t.Optional(t.String({ minLength: 10, maxLength: 10 })),
        }),
        detail: {
            tags: ["GEM Scanner"],
            summary:
                "Start a queued GeM advance-search scan for Bid End Date From/To range (default today+10 IST)",
        },
    });
}
