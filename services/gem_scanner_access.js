import { AUTHORITIES } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import { getCurrentUser } from "./authentication.js";

/**
 * GEM Scanner access.
 * - USE_PAGE_GEM_CATEGORIES: open the Scanner page (tile) and scan history.
 * - Each tab and the Scan button has its own authority on top of the page one.
 * Super admins pass everything.
 */
export const GEM_SCANNER_FEATURES = {
    START_SCAN: AUTHORITIES.START_GEM_SCAN,
    DIRECT_SEARCH: AUTHORITIES.USE_GEM_SCANNER_DIRECT_SEARCH,
    ADVANCE_SEARCH: AUTHORITIES.USE_GEM_SCANNER_ADVANCE_SEARCH,
    CATEGORIES: AUTHORITIES.USE_GEM_SCANNER_CATEGORIES,
    IN_SCOPE_PHRASES: AUTHORITIES.USE_GEM_SCANNER_IN_SCOPE_PHRASES,
    SCOPE: AUTHORITIES.USE_GEM_SCANNER_SCOPE,
    ELIGIBILITY_RULES: AUTHORITIES.USE_GEM_SCANNER_ELIGIBILITY_RULES,
    /** Vendors + AI Rules tabs share MANAGE_GEM_VENDORS (with page authority). */
    VENDORS: AUTHORITIES.MANAGE_GEM_VENDORS,
    AI_RULES: AUTHORITIES.MANAGE_GEM_VENDORS,
};

/** True when the user has the Scanner page authority and every listed feature authority. */
export function hasGemScannerAccess({ authorities, super_admin = false }, ...features) {
    if (super_admin) return true;
    if (!hasAuthority(authorities, AUTHORITIES.USE_PAGE_GEM_CATEGORIES)) return false;
    return features.every((feature) => hasAuthority(authorities, feature));
}

/** True when the user has the page authority and at least one of the listed feature authorities. */
function hasAnyGemScannerAccess({ authorities, super_admin = false }, ...features) {
    if (super_admin) return true;
    if (!hasAuthority(authorities, AUTHORITIES.USE_PAGE_GEM_CATEGORIES)) return false;
    return features.some((feature) => hasAuthority(authorities, feature));
}

/** Flags for the Scanner page (tabs + Scan button) from the session. */
export function gemScannerPageAccess(session) {
    const user = { authorities: session?.authorities, super_admin: !!session?.super_admin };
    const tabs = {
        direct: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.DIRECT_SEARCH),
        advance: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.ADVANCE_SEARCH),
        categories: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.CATEGORIES),
        inScope: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.IN_SCOPE_PHRASES),
        scope: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.SCOPE),
        eligibilityRules: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.ELIGIBILITY_RULES),
        vendors: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.VENDORS),
        aiRules: hasGemScannerAccess(user, GEM_SCANNER_FEATURES.AI_RULES),
    };
    return {
        ...tabs,
        // Scan needs the scan authority and a tab to pick what to scan from.
        canStartScan:
            hasGemScannerAccess(user, GEM_SCANNER_FEATURES.START_SCAN) &&
            (tabs.direct || tabs.advance),
    };
}

/**
 * API guard. Pass `all` (every authority required) and/or `any` (at least one required).
 * Returns the current user, or null with `set.status` 401 / 403.
 */
export async function requireGemScannerAuthority({ cookie, set, all = [], any = [] }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return null;
    }
    const user = { authorities: currentUser.authorities, super_admin: currentUser.super_admin };
    const allowed =
        hasGemScannerAccess(user, ...all) && (!any.length || hasAnyGemScannerAccess(user, ...any));
    if (!allowed) {
        set.status = 403;
        return null;
    }
    return currentUser;
}

export const scannerAuthError = (set) => ({
    error: set.status === 401 ? "Unauthorized" : "Missing authority",
});
