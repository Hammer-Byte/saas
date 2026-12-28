import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { log, color } from "./console.js";

const FILE = join(import.meta.dir, "sent_tenders.json");

/**
 * The tenders this agent has already sent (file next to the agent). A tender is sent again only when it is new,
 * or its dates or categories differ from what was sent last time.
 */
export function openSentLog() {
    let sent = {};
    if (existsSync(FILE)) {
        try {
            sent = JSON.parse(readFileSync(FILE, "utf8")) || {};
        } catch {
            log(color.yellow("sent_tenders.json could not be read; starting with an empty list"));
        }
    }
    const signature = ({ categories, start, end }) => JSON.stringify([[...categories].sort((a, b) => a - b), start || null, end || null]);

    return {
        isUnchanged(tenderId, details) {
            const previous = sent[tenderId];
            return !!previous && signature(previous) === signature(details);
        },
        async record(tenderId, details) {
            sent[tenderId] = { categories: details.categories, start: details.start || null, end: details.end || null, sent_on: new Date().toISOString() };
            await Bun.write(FILE, JSON.stringify(sent, null, 1));
        },
    };
}
