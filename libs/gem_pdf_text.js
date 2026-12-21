import { mkdtemp, readdir, readFile, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { logger } from "@hammerbyte/utils";
import { getMediaById } from "../db/media.js";

/** Below this length after trim, try OCR (image-heavy / empty digital text). */
export const MIN_DIGITAL_TEXT_CHARS = 80;

function mediaDirectory() {
    return String(Bun.env.DIRECTORY_MEDIA || "").trim();
}

async function spawnCapture(command, args) {
    const process = Bun.spawn([command, ...args], {
        stdout: "pipe",
        stderr: "pipe",
    });
    const stdout = await new Response(process.stdout).text();
    const stderr = await new Response(process.stderr).text();
    const code = await process.exited;
    return { code, stdout, stderr };
}

/** Digital text only (no OCR). Used for structured bid field parsing. */
export async function readPdfDigitalText(filePath) {
    const { code, stdout, stderr } = await spawnCapture("pdftotext", [
        "-layout",
        filePath,
        "-",
    ]);
    if (code !== 0) {
        throw new Error(stderr.trim() || `pdftotext failed for ${filePath}`);
    }
    return stdout || "";
}

async function ocrPdfWithTesseract(filePath) {
    const workDir = await mkdtemp(join(tmpdir(), "gem-ocr-"));
    const prefix = join(workDir, "page");
    try {
        const render = await spawnCapture("pdftoppm", ["-png", "-r", "200", filePath, prefix]);
        if (render.code !== 0) {
            logger.error(
                `pdftoppm failed for ${filePath}: ${render.stderr.trim() || render.code}`,
            );
            return "";
        }

        const files = (await readdir(workDir))
            .filter((name) => name.endsWith(".png"))
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        if (!files.length) {
            logger.error(`pdftoppm produced no pages for ${filePath}`);
            return "";
        }

        const parts = [];
        for (const name of files) {
            const imagePath = join(workDir, name);
            const { code, stdout, stderr } = await spawnCapture("tesseract", [
                imagePath,
                "stdout",
                "-l",
                "eng",
            ]);
            if (code !== 0) {
                logger.error(
                    `tesseract failed for ${imagePath}: ${stderr.trim() || code}`,
                );
                continue;
            }
            const pageText = String(stdout || "").trim();
            if (pageText) parts.push(pageText);
        }
        return parts.join("\n\n");
    } catch (error) {
        logger.error(`OCR failed for ${filePath}: ${error}`);
        return "";
    } finally {
        await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
}

/**
 * Prefer pdftotext; if too short, fall back to Tesseract OCR.
 * Never throws for OCR misses — returns whatever text we have (possibly empty).
 */
export async function extractPdfText(filePath) {
    let digital = "";
    try {
        digital = await readPdfDigitalText(filePath);
    } catch (error) {
        logger.error(`pdftotext failed for ${filePath}: ${error}`);
        digital = "";
    }

    const trimmedDigital = String(digital || "").trim();
    if (trimmedDigital.length >= MIN_DIGITAL_TEXT_CHARS) {
        return digital;
    }

    logger.info(
        `PDF text short (${trimmedDigital.length} chars); trying OCR: ${filePath}`,
    );
    const ocrText = await ocrPdfWithTesseract(filePath);
    const trimmedOcr = String(ocrText || "").trim();
    if (trimmedOcr.length > trimmedDigital.length) {
        return ocrText;
    }
    return digital;
}

export async function resolveMediaDiskPath(mediaId) {
    const id = Number(mediaId);
    if (!(id >= 1)) return null;
    const dir = mediaDirectory();
    if (!dir) return null;
    const media = await getMediaById({ id });
    if (!media?.file) return null;
    return join(dir, String(media.file));
}

function isPdfPath(pathOrName) {
    return /\.pdf$/i.test(String(pathOrName || ""));
}

/**
 * Strips what is not English from text about to be stored: letters and marks of every non-Latin script (Hindi etc.,
 * which also arrive garbled from PDF fonts), replacement/control/private-use characters. Punctuation, digits and
 * symbols such as ₹ stay. Lines left without a letter or digit are dropped and whitespace is collapsed.
 */
export function cleanExtractedText(text) {
    return String(text || "")
        .replace(/(?!\p{Script=Latin})[\p{L}\p{M}]|[\p{Cc}\p{Co}\p{Cs}\u200B-\u200F\u202A-\u202E\u2060\uFEFF\uFFFD]/gu, (char) =>
            char === "\n" || char === "\t" ? char : "",
        )
        .split("\n")
        .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
        .filter((line) => /[A-Za-z0-9]/.test(line))
        .join("\n")
        .trim();
}

/**
 * Build labeled bid + SOW/spec text for storage and phrase matching.
 * @param {{ bidFilePath?: string|null, specificationLinks?: Array<{label?: string, media_id?: number, url?: string}> }} args
 */
export async function buildCombinedExtractedText({
    bidFilePath = null,
    specificationLinks = [],
} = {}) {
    const sections = [];

    if (bidFilePath) {
        try {
            const bidText = cleanExtractedText(await extractPdfText(bidFilePath));
            if (String(bidText || "").trim()) {
                sections.push({ label: "Bid document", text: bidText });
            }
        } catch (error) {
            logger.error(`Bid text extraction failed for ${bidFilePath}: ${error}`);
        }
    }

    for (const item of specificationLinks || []) {
        const mediaId = Number(item?.media_id);
        if (!(mediaId >= 1)) continue;
        const diskPath = await resolveMediaDiskPath(mediaId);
        if (!diskPath) continue;

        const hint = `${item?.label || ""} ${item?.url || ""} ${diskPath}`;
        if (!isPdfPath(hint) && !/\.pdf(\?|#|$)/i.test(String(item?.url || ""))) {
            const media = await getMediaById({ id: mediaId });
            if (!isPdfPath(media?.file) && !isPdfPath(media?.name)) continue;
        }

        const label =
            String(item?.label || "").trim() || "Scope of Work / Specification Document";
        try {
            const text = cleanExtractedText(await extractPdfText(diskPath));
            if (String(text || "").trim()) {
                sections.push({ label, text });
            }
        } catch (error) {
            logger.error(`Spec text extraction failed for media #${mediaId}: ${error}`);
        }
    }

    if (!sections.length) return null;

    return sections
        .map((section) => `--- ${section.label} ---\n${String(section.text || "").trim()}`)
        .join("\n\n");
}

/** Absolute path to a MEDIA row if the file looks like a PDF. */
export async function mediaPdfPathIfPresent(mediaId) {
    const path = await resolveMediaDiskPath(mediaId);
    if (!path) return null;
    try {
        await readFile(path);
        return path;
    } catch {
        return null;
    }
}
