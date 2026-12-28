import { logger } from "@hammerbyte/utils";
import { getIstDateTime } from "../libs/date.js";
import { executeSQLQuery } from "../libs/db.js";

/** A scheduled run is waiting for an agent: remembers which categories its tenders belong to. */
export async function createGemTenderScanAgentRun({ run_id, category_ids = [] }) {
    await executeSQLQuery(
        (sql) => sql`
            INSERT INTO GEM_TENDER_SCAN_AGENT_RUNS (run_id, category_ids)
            VALUES (${run_id}, ${category_ids.join(",") || null})
        `,
    ).catch((error) => {
        logger.error(`createGemTenderScanAgentRun: ${error}`);
    });
}

export async function getGemTenderScanAgentRunByRunId({ run_id }) {
    return await executeSQLQuery(
        (sql) => sql`SELECT * FROM GEM_TENDER_SCAN_AGENT_RUNS WHERE run_id = ${run_id}`,
    )
        .then((result) => (result.length ? result[0] : null))
        .catch((error) => {
            logger.error(`getGemTenderScanAgentRunByRunId: ${error}`);
            return null;
        });
}

/** An agent takes the run: remembers who, and starts the "last heard of" clock. */
export async function updateGemTenderScanAgentRunClaimByRunId({ run_id, agent_user_id }) {
    const now = getIstDateTime();
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_AGENT_RUNS
            SET agent_user_id = ${agent_user_id}, total = 0, processed = 0, claimed_on = ${now}, last_seen_on = ${now}
            WHERE run_id = ${run_id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanAgentRunClaimByRunId: ${error}`);
    });
}

/** Counts reported by the agent; also its heartbeat. */
export async function updateGemTenderScanAgentRunProgressByRunId({ run_id, total, processed }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_AGENT_RUNS
            SET total = ${total}, processed = ${processed}, last_seen_on = ${getIstDateTime()}
            WHERE run_id = ${run_id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanAgentRunProgressByRunId: ${error}`);
    });
}

/** Retry: the run waits for an agent again with fresh counts. */
export async function resetGemTenderScanAgentRunByRunId({ run_id }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_AGENT_RUNS
            SET agent_user_id = NULL, total = 0, processed = 0, claimed_on = NULL, last_seen_on = NULL
            WHERE run_id = ${run_id}
        `,
    ).catch((error) => {
        logger.error(`resetGemTenderScanAgentRunByRunId: ${error}`);
    });
}

/** Active runs whose agent has not reported since `before` (IST "YYYY-MM-DD HH:mm:ss"). */
export async function getAllStaleGemTenderScanAgentRuns({ before }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT AGENT_RUNS.run_id, RUNS.status
            FROM GEM_TENDER_SCAN_AGENT_RUNS AS AGENT_RUNS
            INNER JOIN GEM_TENDER_SCAN_RUNS AS RUNS ON RUNS.id = AGENT_RUNS.run_id
            WHERE RUNS.status IN ('running', 'stopping')
              AND AGENT_RUNS.last_seen_on < ${before}
            ORDER BY AGENT_RUNS.run_id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllStaleGemTenderScanAgentRuns: ${error}`);
            return [];
        });
}

/** Running GeM scans whose agent went quiet since `before`: they wait for an agent to carry on. Oldest first. */
export async function getAllWaitingGemTenderScanAgentRuns({ before }) {
    return await executeSQLQuery(
        (sql) => sql`
            SELECT AGENT_RUNS.run_id
            FROM GEM_TENDER_SCAN_AGENT_RUNS AS AGENT_RUNS
            INNER JOIN GEM_TENDER_SCAN_RUNS AS RUNS ON RUNS.id = AGENT_RUNS.run_id
            WHERE RUNS.status = 'running'
              AND RUNS.scan_type = 'date_range'
              AND AGENT_RUNS.last_seen_on < ${before}
            ORDER BY AGENT_RUNS.run_id ASC
        `,
    )
        .then((result) => Array.from(result ?? []))
        .catch((error) => {
            logger.error(`getAllWaitingGemTenderScanAgentRuns: ${error}`);
            return [];
        });
}

/**
 * A new agent carries on with a scan whose agent went quiet. The UPDATE only succeeds while the run is still quiet
 * since `before`, so two agents never take the same scan. Returns true when this agent got it.
 */
export async function updateGemTenderScanAgentRunTakeOverByRunId({ run_id, agent_user_id, before }) {
    const now = getIstDateTime();
    return await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_AGENT_RUNS
            SET agent_user_id = ${agent_user_id}, claimed_on = ${now}, last_seen_on = ${now}
            WHERE run_id = ${run_id} AND last_seen_on < ${before}
        `,
    )
        .then((result) => Number(result?.affectedRows ?? result?.changes ?? 0) > 0)
        .catch((error) => {
            logger.error(`updateGemTenderScanAgentRunTakeOverByRunId: ${error}`);
            return false;
        });
}

/** The agent let go of its scan (closed): it counts as quiet from the start of time, so any agent may take it. */
export async function updateGemTenderScanAgentRunReleaseByRunId({ run_id }) {
    await executeSQLQuery(
        (sql) => sql`
            UPDATE GEM_TENDER_SCAN_AGENT_RUNS
            SET last_seen_on = ${getIstDateTime(new Date(0))}
            WHERE run_id = ${run_id}
        `,
    ).catch((error) => {
        logger.error(`updateGemTenderScanAgentRunReleaseByRunId: ${error}`);
    });
}
