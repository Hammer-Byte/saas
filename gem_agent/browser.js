// Opens the browser the agent drives: Firefox, Chrome or Edge, always as a private (incognito / InPrivate) window.
import { Browser, Builder } from "selenium-webdriver";
import chrome from "selenium-webdriver/chrome.js";
import edge from "selenium-webdriver/edge.js";
import firefox from "selenium-webdriver/firefox.js";
import { existsSync } from "fs";
import { join } from "path";
import { color, log, shortError } from "./console.js";

export const BROWSERS = ["chrome", "edge", "firefox"];
const WINDOW = { width: 1600, height: 1000 };

/** Asks Firefox itself whether its window is private. Returns true / false, or null when it cannot be asked. */
async function isFirefoxPrivate(driver) {
    try {
        await driver.setContext(firefox.Context.CHROME);
        return !!(await driver.executeScript(
            `const { PrivateBrowsingUtils } = ChromeUtils.importESModule("resource://gre/modules/PrivateBrowsingUtils.sys.mjs");
             return PrivateBrowsingUtils.isWindowPrivate(window);`,
        ));
    } catch {
        return null;
    } finally {
        await driver.setContext(firefox.Context.CONTENT).catch(() => {});
    }
}

async function openFirefox(show) {
    const options = new firefox.Options().windowSize(WINDOW);
    options.setPreference("browser.privatebrowsing.autostart", true);
    if (!show) options.addArguments("-headless");
    // Lets the agent ask Firefox whether the window really is private (nothing is opened to the network).
    const service = new firefox.ServiceBuilder().addArguments("--allow-system-access");
    const driver = await new Builder().forBrowser(Browser.FIREFOX).setFirefoxOptions(options).setFirefoxService(service).build();
    const isPrivate = await isFirefoxPrivate(driver);
    if (isPrivate === false) {
        await driver.quit().catch(() => {});
        throw new Error("Firefox did not open a private window; not scanning in a normal one");
    }
    return { driver, note: isPrivate ? "private window confirmed" : "could not confirm that the window is private" };
}

async function openChrome(show) {
    const options = new chrome.Options().addArguments("--incognito", `--window-size=${WINDOW.width},${WINDOW.height}`, "--no-first-run", "--no-default-browser-check");
    if (!show) options.addArguments("--headless=new");
    const driver = await new Builder().forBrowser(Browser.CHROME).setChromeOptions(options).build();
    return { driver, note: "incognito window" };
}

async function openEdge(show) {
    const options = new edge.Options().addArguments("--inprivate", `--window-size=${WINDOW.width},${WINDOW.height}`, "--no-first-run");
    if (!show) options.addArguments("--headless=new");
    const driver = await new Builder().forBrowser(Browser.EDGE).setEdgeOptions(options).build();
    return { driver, note: "InPrivate window" };
}

/** True when the browser looks installed; stops Selenium from downloading one that is missing. */
function isInstalled(name) {
    if (process.platform === "win32") {
        const roots = [Bun.env.PROGRAMFILES, Bun.env["PROGRAMFILES(X86)"], Bun.env.LOCALAPPDATA].filter(Boolean);
        const parts = { chrome: ["Google", "Chrome", "Application", "chrome.exe"], edge: ["Microsoft", "Edge", "Application", "msedge.exe"], firefox: ["Mozilla Firefox", "firefox.exe"] }[name];
        return roots.some((root) => existsSync(join(root, ...parts)));
    }
    if (process.platform === "darwin") {
        return existsSync({ chrome: "/Applications/Google Chrome.app", edge: "/Applications/Microsoft Edge.app", firefox: "/Applications/Firefox.app" }[name]);
    }
    const commands = { chrome: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"], edge: ["microsoft-edge", "microsoft-edge-stable"], firefox: ["firefox", "firefox-esr"] }[name];
    return commands.some((command) => Bun.which(command));
}

const OPENERS = { chrome: openChrome, edge: openEdge, firefox: openFirefox };

/** Opens `wanted` ("auto" tries Chrome, Edge, then Firefox and uses the first one that starts). Returns the driver. */
export async function openBrowser(wanted, show) {
    const candidates = wanted === "auto" ? BROWSERS.filter(isInstalled) : [wanted];
    const problems = [];
    if (!candidates.length) throw new Error("No Chrome, Edge or Firefox found. Install one of them (or pass --browser).");
    for (const name of candidates) {
        try {
            const { driver, note } = await OPENERS[name](show);
            log(color.dim(`Browser: ${name}, ${note}`));
            return driver;
        } catch (error) {
            problems.push(`${name}: ${shortError(error)}`);
            if (candidates.length > 1) log(color.yellow(`Could not start ${name}, trying the next one…`));
        }
    }
    throw new Error(`No browser could be started (${problems.join(" | ")}). Install Chrome, Edge or Firefox.`);
}
