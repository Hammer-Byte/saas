import { logger } from "@hammerbyte/utils";
import { failStaleGemAgentRuns } from "../services/gem_agent.js";

const TICK_MS = 60 * 1000;

/** Every minute: a scan whose agent stopped reporting is ended (failed, or stopped when the user had pressed Stop). */
export function startGemAgentWatcher() {
    setInterval(() => {
        failStaleGemAgentRuns().catch((error) => logger.error(`gem agent watch: ${error}`));
    }, TICK_MS);
}
