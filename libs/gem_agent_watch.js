import { logger } from "@hammerbyte/utils";
import { markStaleGemAgentRuns } from "../services/gem_agent.js";

const TICK_MS = 60 * 1000;

/** Every minute: a scan whose agent stopped reporting is marked "Waiting for an agent" (ended as stopped when the user had pressed Stop). */
export function startGemAgentWatcher() {
    setInterval(() => {
        markStaleGemAgentRuns().catch((error) => logger.error(`gem agent watch: ${error}`));
    }, TICK_MS);
}
