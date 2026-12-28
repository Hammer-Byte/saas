import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { log, color } from "./console.js";

/** Next to the agent: gem_agent/sent_tenders.json (git-ignored). Safe to delete; the tenders are then sent again. */
export const SENT_FILE = join(import.meta.dir, "sent_tenders.json");

/**
 * The tenders this agent has already sent: { "GEM/2026/B/1": { categories: [19, 20], start, end, sent_on } }.
 * A tender is sent only when it is not in the file, its Start/End date on GeM differs from what was sent,
 * or it was found for a category that was not sent yet.
 */
export function openSentLog() {
    let sent = {};
    if (existsSync(SENT_FILE)) {
        try {
            sent = JSON.parse(readFileSync(SENT_FILE, "utf8")) || {};
        } catch {
            log(color.yellow("sent_tenders.json could not be read; starting with an empty list"));
        }
    }
    const sameDates = (previous, details) => (previous.start || null) === (details.start || null) && (previous.end || null) === (details.end || null);

    return {
        isUnchanged(tenderId, details) {
            const previous = sent[tenderId];
            return !!previous && sameDates(previous, details) && details.categories.every((id) => previous.categories.includes(id));
        },
        async record(tenderId, details) {
            const previous = sent[tenderId];
            // Same dates: the categories add up. New dates: the tender was sent again for the categories of this scan.
            const categories = previous && sameDates(previous, details) ? [...new Set([...previous.categories, ...details.categories])] : details.categories;
            sent[tenderId] = { categories: categories.sort((a, b) => a - b), start: details.start || null, end: details.end || null, sent_on: new Date().toISOString() };
            await Bun.write(SENT_FILE, JSON.stringify(sent, null, 1));
        },
    };
}
