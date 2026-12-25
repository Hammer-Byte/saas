import { statSync } from "node:fs";
import { join } from "node:path";

const publicDir = join(import.meta.dir, "..", "public");

/**
 * Adds ?v=<last modified time> to local /public .js and .css references in rendered HTML, so a browser
 * fetches a changed file instead of reusing its cached copy.
 */
export function versionPublicAssets(html) {
    return String(html).replace(/(src|href)="\/public\/([^"?#]+\.(?:js|css))"/g, (match, attribute, file) => {
        try {
            const version = Math.floor(statSync(join(publicDir, file)).mtimeMs);
            return `${attribute}="/public/${file}?v=${version}"`;
        } catch {
            return match;
        }
    });
}
