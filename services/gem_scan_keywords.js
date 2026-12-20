import {
    createGemScanKeyword,
    deleteGemScanKeywordById,
    getAllGemScanKeywords,
    getGemScanKeywordById,
    updateGemScanKeywordById,
} from "../db/gem_scan_keywords.js";
import { getGemTenderCategoryById } from "../db/gem_tender_categories.js";
import { GEM_SCANNER_FEATURES, requireGemScannerAuthority } from "./gem_scanner_access.js";

/** Legacy Direct Search APIs (UI removed). */
async function requireScannerAuthority({ cookie, set, scan = false }) {
    return await requireGemScannerAuthority({
        cookie,
        set,
        all: scan
            ? [GEM_SCANNER_FEATURES.START_SCAN, GEM_SCANNER_FEATURES.CATEGORIES]
            : [GEM_SCANNER_FEATURES.CATEGORIES],
    });
}

function asKeyword(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ");
}

export async function getGemScanKeywords({ cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }
    set.status = 200;
    return { keywords: await getAllGemScanKeywords() };
}

export async function addGemScanKeyword({ body, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const keyword = asKeyword(body?.keyword);
    if (!keyword) {
        set.status = 400;
        return { error: "Keyword is required" };
    }

    const tenderCategoryId = Number(body?.tender_category_id);
    if (!(tenderCategoryId >= 1)) {
        set.status = 400;
        return { error: "HammerByte category is required" };
    }
    const category = await getGemTenderCategoryById({ id: tenderCategoryId });
    if (!category) {
        set.status = 400;
        return { error: "HammerByte category not found" };
    }

    const id = await createGemScanKeyword({
        keyword,
        exact_search: !!body?.exact_search,
        tender_category_id: tenderCategoryId,
    });
    if (!id) {
        set.status = 409;
        return { error: "Failed to create keyword (duplicate?)" };
    }

    set.status = 201;
    return {
        message: "Keyword created",
        keyword: await getGemScanKeywordById({ id }),
    };
}

export async function updateGemScanKeyword({ params, body, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingKeyword = await getGemScanKeywordById({ id: params.id });
    if (!existingKeyword) {
        set.status = 404;
        return { error: "Keyword not found" };
    }

    const keyword = asKeyword(body?.keyword);
    if (!keyword) {
        set.status = 400;
        return { error: "Keyword is required" };
    }

    const tenderCategoryId = Number(body?.tender_category_id);
    if (!(tenderCategoryId >= 1)) {
        set.status = 400;
        return { error: "HammerByte category is required" };
    }
    const category = await getGemTenderCategoryById({ id: tenderCategoryId });
    if (!category) {
        set.status = 400;
        return { error: "HammerByte category not found" };
    }

    await updateGemScanKeywordById({
        id: existingKeyword.id,
        keyword,
        exact_search: !!body?.exact_search,
        tender_category_id: tenderCategoryId,
    });

    set.status = 200;
    return {
        message: "Keyword updated",
        keyword: await getGemScanKeywordById({ id: existingKeyword.id }),
    };
}

export async function deleteGemScanKeyword({ params, cookie, set }) {
    if (!(await requireScannerAuthority({ cookie, set }))) {
        return { error: set.status === 401 ? "Unauthorized" : "Missing authority" };
    }

    const existingKeyword = await getGemScanKeywordById({ id: params.id });
    if (!existingKeyword) {
        set.status = 404;
        return { error: "Keyword not found" };
    }

    await deleteGemScanKeywordById({ id: existingKeyword.id });
    set.status = 204;
}

export async function startGemScanKeywordScan({ set }) {
    set.status = 410;
    return {
        error: "Direct Search keyword scans were removed; use Scanner date-range Scan",
        processing: false,
    };
}
