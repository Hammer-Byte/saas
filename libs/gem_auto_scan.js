import { logger } from "@hammerbyte/utils";
import {
    getGemScanAutoSetting,
    updateGemScanAutoLastStartedById,
} from "../db/gem_scan_auto_settings.js";
import { getUserContextById } from "../services/authentication.js";
import { enqueueGemDateRangeScan, resolveGemScanSystemUserId } from "../services/gem_scanner.js";

const TICK_MS = 60 * 1000;
let ticking = false;

async function runAutoScanIfDue() {
    if (ticking) return;
    ticking = true;
    try {
        const setting = await getGemScanAutoSetting();
        if (!Number(setting.enabled)) return;
        const intervalMs = (Number(setting.interval_hours) || 24) * 3600000;
        const last = Number(setting.last_started_ms) || 0;
        if (last && Date.now() - last < intervalMs) return;

        // Runs as the user chosen when the schedule was saved; before anyone has, as the first super admin.
        // A chosen user who has since been deactivated falls back to the first super admin.
        let actorId = Number(setting.updated_by) >= 1 ? Number(setting.updated_by) : null;
        if (actorId && !(await getUserContextById({ id: actorId }))) {
            logger.error(`gem auto scan: user #${actorId} is no longer active, using the first super admin`);
            actorId = null;
        }
        if (!actorId) actorId = await resolveGemScanSystemUserId();
        if (!(actorId >= 1)) {
            logger.error("gem auto scan: no user to attribute the run to");
            return;
        }
        const queued = await enqueueGemDateRangeScan({
            createdBy: actorId,
            skipIfActive: true,
            triggerSource: "auto",
        });
        if (queued.skipped) {
            logger.info(`gem auto scan skipped: ${queued.error}`);
            return;
        }
        if (!queued.ok) {
            logger.error(`gem auto scan failed to queue: ${queued.error}`);
            return;
        }
        await updateGemScanAutoLastStartedById({ last_started_ms: Date.now() });
        logger.info(`gem auto scan queued ${queued.runIds.length} run(s) #${queued.runIds.join(", #")} (${queued.start} → ${queued.end})`);
    } catch (error) {
        logger.error(`gem auto scan tick: ${error}`);
    } finally {
        ticking = false;
    }
}

/** Checks every minute whether the configured interval has passed since the last automatic scan. */
export function startGemAutoScanWatcher() {
    setInterval(runAutoScanIfDue, TICK_MS);
    runAutoScanIfDue();
}
