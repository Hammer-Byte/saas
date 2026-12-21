import {
    getGemAiAnalysisSetting,
    updateGemAiAnalysisSettingById,
} from "../db/gem_ai_analysis_settings.js";
import {
    GEM_SCANNER_FEATURES,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

const TRI_STATE = ["yes", "no", "any"];
const MAX_BATCH_SIZE = 100;
const MAX_DAYS = 365;

export function toPublicGemAiAnalysisSettings(setting) {
    return {
        enabled: !!Number(setting.enabled),
        apply_action: !!Number(setting.apply_action),
        batch_size: Number(setting.batch_size),
        untouched: setting.untouched,
        unassigned: setting.unassigned,
        ends_from_days: Number(setting.ends_from_days),
        ends_within_days: Number(setting.ends_within_days),
    };
}

export async function getGemAiAnalysisSettings({ cookie, set }) {
    if (!(await requireGemScannerAuthority({ cookie, set, all: [GEM_SCANNER_FEATURES.AI_MODEL] }))) {
        return scannerAuthError(set);
    }
    set.status = 200;
    return { settings: toPublicGemAiAnalysisSettings(await getGemAiAnalysisSetting()) };
}

export async function updateGemAiAnalysisSettings({ body, cookie, set }) {
    const currentUser = await requireGemScannerAuthority({
        cookie,
        set,
        all: [GEM_SCANNER_FEATURES.AI_MODEL],
    });
    if (!currentUser) return scannerAuthError(set);

    if (body.batch_size < 1 || body.batch_size > MAX_BATCH_SIZE) {
        set.status = 400;
        return { error: `Batch size must be between 1 and ${MAX_BATCH_SIZE}` };
    }
    if (!TRI_STATE.includes(body.untouched) || !TRI_STATE.includes(body.unassigned)) {
        set.status = 400;
        return { error: "Untouched and Unassigned must be yes, no or any" };
    }
    if (
        body.ends_from_days < 0 ||
        body.ends_within_days > MAX_DAYS ||
        body.ends_from_days >= body.ends_within_days
    ) {
        set.status = 400;
        return { error: `Ending window must satisfy 0 ≤ from < to ≤ ${MAX_DAYS} days` };
    }

    await updateGemAiAnalysisSettingById({
        enabled: body.enabled,
        apply_action: body.apply_action,
        batch_size: body.batch_size,
        untouched: body.untouched,
        unassigned: body.unassigned,
        ends_from_days: body.ends_from_days,
        ends_within_days: body.ends_within_days,
        updated_by: currentUser.id,
    });
    set.status = 200;
    return {
        message: "AI analysis settings saved",
        settings: toPublicGemAiAnalysisSettings(await getGemAiAnalysisSetting()),
    };
}
