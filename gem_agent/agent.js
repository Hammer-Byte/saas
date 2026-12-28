#!/usr/bin/env bun
// GeM agent: runs on your computer. It takes the scans scheduled on the server one after another, searches GeM with
// its own browser, and sends every tender (bid + scope-of-work files) to the server, reporting total / processed.
import { Browser, Builder } from "selenium-webdriver";
import firefox from "selenium-webdriver/firefox.js";
import { readArgs } from "./args.js";
import { AuthError, createApi, RunLostError } from "./api.js";
import { color, log, shortError } from "./console.js";
import { runScan } from "./run.js";
import { openSentLog, SENT_FILE } from "./sent_log.js";

const IDLE_WAIT_MS = 300000; // nothing scheduled: ask again in 5 minutes
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function openBrowser(show) {
    const options = new firefox.Options().windowSize({ width: 1600, height: 1000 });
    if (!show) options.addArguments("-headless");
    return await new Builder().forBrowser(Browser.FIREFOX).setFirefoxOptions(options).build();
}

const { token, host, show } = readArgs(process.argv.slice(2));
const api = createApi({ host, token });
const sentLog = openSentLog();
log(`Sent tenders are remembered in ${SENT_FILE}`);
let driver = null;
let currentRun = null;

const closeBrowser = async () => {
    await driver?.quit().catch(() => {});
    driver = null;
};

// Ctrl+C: let go of the scan; it keeps running on the server, waiting for an agent (this one later, or another) to carry on.
process.on("SIGINT", async () => {
    console.log("\nStopping…");
    if (currentRun) await api.finish(currentRun.id, { released: true }).catch(() => {});
    await closeBrowser();
    process.exit(130);
});

/** One scheduled scan from start to finish; whatever happens, the server is told how it ended. */
async function work(run) {
    currentRun = run;
    log(color.bold(`Scan #${run.id}: ${run.keyword}`) + color.dim(run.start ? ` · bid end ${run.start} → ${run.end}` : ""));
    try {
        driver ||= await openBrowser(show);
        const outcome = await runScan({ driver, api, run, sentLog });
        const status = await api.finish(run.id, { stopped: outcome === "stopped" });
        log(`Scan #${run.id} ${status === "completed" ? color.green(status) : color.yellow(status)}`);
    } catch (error) {
        if (error instanceof AuthError) throw error;
        log(color.red(`Scan #${run.id} failed: ${shortError(error)}`));
        await closeBrowser(); // the next scan starts with a fresh browser
        if (!(error instanceof RunLostError)) await api.finish(run.id, { error: shortError(error) }).catch(() => {});
    } finally {
        currentRun = null;
    }
}

console.log(color.bold("\nGeM agent") + color.dim(`  ${host}  (Ctrl+C to stop)\n`));
try {
    while (true) {
        const run = await api.claim().catch((error) => {
            if (error instanceof AuthError) throw error;
            log(color.yellow(`Could not reach the server: ${shortError(error)}`));
            return null;
        });
        if (!run) {
            log("No scheduled scan. Checking again in 5 minutes…");
            await sleep(IDLE_WAIT_MS);
            continue;
        }
        await work(run);
    }
} catch (error) {
    console.log(color.red(`\n${shortError(error)}`));
    await closeBrowser();
    process.exit(1);
}
