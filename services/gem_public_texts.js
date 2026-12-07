import {
    getGemPublicTexts,
    upsertGemPublicTexts,
} from "../db/gem_public_texts.js";
import {
    GEM_SCANNER_FEATURES,
    hasGemScannerAccess,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

const MAX_TEXT_CHARS = 100000;

/** Each text is edited from its own Scanner tab and guarded by that tab's authority. */
const TEXT_FEATURES = {
    scope_text: { feature: GEM_SCANNER_FEATURES.SCOPE, label: "Scope text" },
    rules_text: { feature: GEM_SCANNER_FEATURES.ELIGIBILITY_RULES, label: "Rules text" },
};

function allowedTextFields(user) {
    return Object.keys(TEXT_FEATURES).filter((field) =>
        hasGemScannerAccess(user, TEXT_FEATURES[field].feature),
    );
}

/** Current texts, for the Scanner page. Only the fields the session may see are returned. */
export async function loadGemPublicTextsForSession(session) {
    const user = { authorities: session?.authorities, super_admin: !!session?.super_admin };
    const fields = allowedTextFields(user);
    if (!fields.length) return {};
    const texts = await ensureTextsRow();
    return Object.fromEntries(fields.map((field) => [field, texts[field]]));
}

function asStoredTexts(row) {
    return {
        scope_text: row?.scope_text != null ? String(row.scope_text) : "",
        rules_text: row?.rules_text != null ? String(row.rules_text) : "",
        updated_on: row?.updated_on || null,
        updated_by: row?.updated_by || null,
    };
}

async function ensureTextsRow() {
    let row = await getGemPublicTexts();
    if (!row) {
        row = await upsertGemPublicTexts({
            scope_text: "",
            rules_text: "",
            updated_by: null,
        });
    }
    return asStoredTexts(row);
}

/** Public: plain-text scope body. */
export async function getPublicScopeText({ set }) {
    const texts = await ensureTextsRow();
    set.headers["content-type"] = "text/plain; charset=utf-8";
    set.status = 200;
    return texts.scope_text;
}

/** Public: plain-text rules body. */
export async function getPublicRulesText({ set }) {
    const texts = await ensureTextsRow();
    set.headers["content-type"] = "text/plain; charset=utf-8";
    set.status = 200;
    return texts.rules_text;
}

export async function getGemPublicTextsApi({ cookie, set }) {
    const currentUser = await requireGemScannerAuthority({
        cookie,
        set,
        any: Object.values(TEXT_FEATURES).map((entry) => entry.feature),
    });
    if (!currentUser) return scannerAuthError(set);
    set.status = 200;
    return { texts: await loadGemPublicTextsForSession(currentUser) };
}

export async function updateGemPublicTextsApi({ body, cookie, set }) {
    const currentUser = await requireGemScannerAuthority({
        cookie,
        set,
        any: Object.values(TEXT_FEATURES).map((entry) => entry.feature),
    });
    if (!currentUser) return scannerAuthError(set);

    const allowed = allowedTextFields(currentUser);
    const patch = {};
    for (const [field, { label }] of Object.entries(TEXT_FEATURES)) {
        if (body?.[field] === undefined) continue;
        if (!allowed.includes(field)) {
            set.status = 403;
            return { error: "Missing authority" };
        }
        const value = String(body[field] ?? "");
        if (value.length > MAX_TEXT_CHARS) {
            set.status = 400;
            return { error: `${label} is too long` };
        }
        patch[field] = value;
    }

    if (!Object.keys(patch).length) {
        set.status = 400;
        return { error: "Provide scope_text and/or rules_text" };
    }

    try {
        const row = await upsertGemPublicTexts({ ...patch, updated_by: currentUser.id });
        const saved = asStoredTexts(row);
        set.status = 200;
        return {
            message: "Saved",
            texts: Object.fromEntries(allowed.map((field) => [field, saved[field]])),
        };
    } catch (error) {
        set.status = 500;
        return { error: "Failed to save texts" };
    }
}
