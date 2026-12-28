import { existsSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { color, log } from "./console.js";

/** The file the start-at-login entry reads the token from (see README). Only rewritten when it already exists. */
const ENV_FILE = join(homedir(), ".config", "gem-agent", "env");

/** Asks for a new token on the terminal. Returns null when there is nobody to ask (no terminal). */
export function askForToken(reason) {
    if (!process.stdin.isTTY) return null;
    console.log(`\n${color.red(reason)}`);
    while (true) {
        const answer = prompt("Paste a new token (get it from the app: browser cookie authentication_token), Ctrl+C to quit:");
        if (answer === null) return null;
        const token = answer.trim();
        if (token) return token;
    }
}

/** Remembers the new token for the next start, when the agent is started from the token file. */
export function saveToken(token) {
    if (!existsSync(ENV_FILE)) return;
    try {
        writeFileSync(ENV_FILE, `GEM_AGENT_TOKEN=${token}\n`, { mode: 0o600 });
        log(color.dim(`Token saved in ${ENV_FILE}`));
    } catch (error) {
        log(color.yellow(`Could not save the token: ${error.message}`));
    }
}
