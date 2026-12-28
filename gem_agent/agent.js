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
import { askForToken, saveToken } from "./token.js";

const IDLE_WAIT_MS = 300000; // nothing scheduled: ask again in 5 minutes
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function openBrowser(show) {
    const options = new firefox.Options().windowSize({ width: 1600, height: 1000 });
    if (!show) options.addArguments("-headless");
    return await new Builder().forBrowser(Browser.FIREFOX).setFirefoxOptions(options).build();
}

let { token, host, show } = readArgs(process.argv.slice(2));
const api = createApi({ host, token });
const sentLog = openSentLog();
log(`Sent tenders are remembered in ${SENT_FILE}`);
let driver = null;
let currentRun = null;

/** Quits Firefox and its driver process; never waits more than 10 seconds on a stuck browser. */
const closeBrowser = async () => {
    const closing = driver;
    driver = null;
    if (!closing) return;
    await Promise.race([closing.quit().catch(() => {}), sleep(10000)]);
};

// Whatever ends the agent (Ctrl+C, terminal closed, kill, a crash): let go of the scan, so it keeps running on the
// server waiting for an agent (this one later, or another) to carry on, and close the browser so nothing stays in memory.
let shuttingDown = false;
async function shutdown(reason, code) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nStopping (${reason})…`);
    if (currentRun) await Promise.race([api.finish(currentRun.id, { released: true }).catch(() => {}), sleep(5000)]);
    await closeBrowser();
    process.exit(code);
}
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(signal, () => shutdown(signal, code));
process.on("uncaughtException", (error) => {
    console.log(color.red(`Unexpected error: ${shortError(error)}`));
    shutdown("unexpected error", 1);
});
process.on("unhandledRejection", (error) => {
    console.log(color.red(`Unexpected error: ${shortError(error)}`));
    shutdown("unexpected error", 1);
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
        if (error instanceof AuthError) {
            await closeBrowser(); // the scan stays on the server and waits for an agent
            throw error;
        }
        log(color.red(`Scan #${run.id} failed: ${shortError(error)}`));
        await closeBrowser(); // the next scan starts with a fresh browser
        if (!(error instanceof RunLostError)) await api.finish(run.id, { error: shortError(error) }).catch(() => {});
    } finally {
        currentRun = null;
    }
}

/** The token was refused (expired, or missing): ask for a new one. Ends the agent when nobody can be asked. */
async function renewToken(reason) {
    const newToken = askForToken(reason);
    if (!newToken) throw new Error(reason);
    api.setToken(newToken);
    saveToken(newToken);
}

console.log(color.bold("\nGeM agent") + color.dim(`  ${host}  (Ctrl+C to stop)\n`));
try {
    if (!token) await renewToken("No token given.");
    while (true) {
        try {
            const run = await api.claim().catch((error) => {
                if (error instanceof AuthError) throw error;
                log(color.yellow(`Could not reach the server: ${shortError(error)}`));
                return null;
            });
            if (!run) {
                await closeBrowser(); // nothing to do: do not keep Firefox in memory while waiting
                log("No scheduled scan. Checking again in 5 minutes…");
                await sleep(IDLE_WAIT_MS);
                continue;
            }
            await work(run);
        } catch (error) {
            if (!(error instanceof AuthError)) throw error;
            await renewToken(shortError(error));
        }
    }
} catch (error) {
    console.log(color.red(`\n${shortError(error)}`));
    await closeBrowser();
    process.exit(1);
}
