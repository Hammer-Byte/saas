import { logger } from "@hammerbyte/utils";
import { defaultGemScanDateRange, msUntilNextIstMidnight } from "./gem_scan_dates.js";
import {
    enqueueGemDateRangeScan,
    resolveGemScanSystemUserId,
} from "../services/gem_scanner.js";

const DAY_MS = 24 * 60 * 60 * 1000;

async function runScheduledDateRangeScan() {
    const actorId = await resolveGemScanSystemUserId();
    if (!(actorId >= 1)) {
        logger.error("gem daily scan: no super admin / support user to attribute the run");
        return;
    }
    const { start, end } = defaultGemScanDateRange();
    const queued = await enqueueGemDateRangeScan({
        start,
        end,
        createdBy: actorId,
        skipIfActive: true,
    });
    if (queued.skipped) {
        logger.info(`gem daily scan skipped: ${queued.error}`);
        return;
    }
    if (!queued.ok) {
        logger.error(`gem daily scan failed to queue: ${queued.error}`);
        return;
    }
    logger.info(
        `gem daily scan queued run #${queued.runId} (${queued.start} → ${queued.end})`,
    );
}

/** Schedule date-range GeM scans at 00:00 Asia/Kolkata every day. */
export function startGemDailyScanWatcher() {
    const waitMs = msUntilNextIstMidnight();
    logger.info(
        `gem daily scan watcher: next run in ${Math.round(waitMs / 60000)} minute(s) (00:00 IST)`,
    );
    setTimeout(() => {
        runScheduledDateRangeScan().catch((error) => {
            logger.error(`gem daily scan tick: ${error}`);
        });
        setInterval(() => {
            runScheduledDateRangeScan().catch((error) => {
                logger.error(`gem daily scan tick: ${error}`);
            });
        }, DAY_MS);
    }, waitMs);
}
