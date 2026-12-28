// Downloads of a tender's documents with the browser's own GeM session, and the scope-of-work links inside a bid PDF.
const SCOPE_LINK_PATTERNS = [
    /Scopework_/i, /\/SOW_/i, /SCOPE_ATC_/i, /fileDownloadPath=/i, /SpecificationDocument/i, /downloadBuyerDoc/i,
    /\/swspec_/i, /\/BoqDocument\/[^?\s]+\.pdf/i, /AdditionalSpecification/i, /BuyerDoc/i, /catalogueDocs/i,
    /upload_nas\/[^?\s]+\/biddoc\//i, /slafds\?/i, /downloadFile/i,
];
const GENERIC_POLICY_LINK = /pdfByDate|downloadOmppdfile|gtc\/pdf/i;

const isPdf = (buffer) => buffer?.subarray(0, 5).toString("latin1") === "%PDF-";

async function sessionOf(driver, gemUrl) {
    const cookies = await driver.manage().getCookies();
    return {
        cookie: cookies.map((item) => `${item.name}=${item.value}`).join("; "),
        userAgent: await driver.executeScript("return navigator.userAgent"),
        referer: gemUrl,
    };
}

async function fetchWithSession(url, session) {
    const response = await fetch(url, {
        headers: { Cookie: session.cookie, "User-Agent": session.userAgent, Referer: session.referer, Accept: "*/*" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) throw new Error("empty file");
    return buffer;
}

/** Same request made by the page itself, for when GeM refuses the direct download. */
async function fetchInBrowser(driver, url) {
    const result = await driver.executeAsyncScript(
        `const done = arguments[arguments.length - 1];
         fetch(arguments[0], { credentials: "include" }).then(async (response) => {
            if (!response.ok) return done({ error: "HTTP " + response.status });
            const reader = new FileReader();
            reader.onload = () => done({ dataUrl: String(reader.result || "") });
            reader.onerror = () => done({ error: "read failed" });
            reader.readAsDataURL(await response.blob());
         }).catch((error) => done({ error: String(error) }));`,
        url,
    );
    if (!result || result.error) throw new Error(result?.error || "in-browser fetch failed");
    return Buffer.from(String(result.dataUrl).split(",")[1] || "", "base64");
}

function scopeLinksOf(pdf) {
    const text = pdf.toString("latin1");
    const links = new Set();
    for (const match of text.matchAll(/\/URI\s*\(([^)]+)\)/g)) {
        const link = match[1].replace(/\\\(/g, "(").replace(/\\\)/g, ")").replace(/\\\//g, "/");
        if (/^https?:\/\//i.test(link)) links.add(link);
    }
    for (const match of text.matchAll(/https?:\/\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]+/g)) {
        const link = match[0].replace(/[.,;)\]]+$/, "");
        if (/gem\.gov\.in/i.test(link)) links.add(link);
    }
    return [...links].filter((link) => SCOPE_LINK_PATTERNS.some((pattern) => pattern.test(link)) && !GENERIC_POLICY_LINK.test(link));
}

function fileNameOf(url, fallback) {
    try {
        const last = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || "");
        if (/\.[A-Za-z0-9]{2,5}$/.test(last)) return last;
    } catch {
        // fall through to the generic name
    }
    return fallback;
}

/**
 * The bid PDF plus its scope-of-work files (a file linked twice is sent once).
 * `onScopeError(url, error)` is told about scope files that could not be downloaded; the tender is still sent.
 */
export async function downloadTenderFiles({ driver, gemUrl, bidUrl, onScopeError }) {
    const session = await sessionOf(driver, gemUrl);
    let bid;
    try {
        bid = await fetchWithSession(bidUrl, session);
        if (!isPdf(bid)) throw new Error("not a PDF");
    } catch (directError) {
        bid = await fetchInBrowser(driver, bidUrl).catch((browserError) => {
            throw new Error(`${directError.message}; in-browser: ${browserError.message}`);
        });
        if (!isPdf(bid)) throw new Error("the bid download was not a PDF");
    }

    const scopeFiles = [];
    const seenContent = new Set();
    for (const url of scopeLinksOf(bid)) {
        try {
            const buffer = await fetchWithSession(url, session);
            const fingerprint = `${buffer.length}:${Bun.hash(buffer)}`;
            if (seenContent.has(fingerprint)) continue;
            seenContent.add(fingerprint);
            scopeFiles.push({ name: fileNameOf(url, `scope-${scopeFiles.length + 1}.pdf`), buffer });
        } catch (error) {
            onScopeError?.(url, error);
        }
    }
    return { bid, scopeFiles };
}
