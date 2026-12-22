import {
    getGemAiAnalysisSetting,
    updateGemAiAnalysisSettingById,
} from "../db/gem_ai_analysis_settings.js";
import {
    GEM_AI_DEFAULT_PROMPT_TEMPLATE,
    effectiveGemAiPromptTemplate,
    validateGemAiPromptTemplate,
} from "../libs/gem_ai_prompt.js";
import {
    GEM_SCANNER_FEATURES,
    requireGemScannerAuthority,
    scannerAuthError,
} from "./gem_scanner_access.js";

export const MAX_AI_SCAN_TENDERS = 2000;
export const MAX_AI_PARALLEL_TENDERS = 20;

export function toPublicGemAiAnalysisSettings(setting) {
    return {
        batch_size: Number(setting.batch_size),
        parallel_count: Number(setting.parallel_count) || 5,
        prompt_template: effectiveGemAiPromptTemplate(setting.prompt_template),
        default_prompt_template: GEM_AI_DEFAULT_PROMPT_TEMPLATE,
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

    if (body.batch_size < 1 || body.batch_size > MAX_AI_SCAN_TENDERS) {
        set.status = 400;
        return { error: `Tenders to scan must be between 1 and ${MAX_AI_SCAN_TENDERS}` };
    }

    if (body.parallel_count < 1 || body.parallel_count > MAX_AI_PARALLEL_TENDERS) {
        set.status = 400;
        return { error: `Tenders sent at once must be between 1 and ${MAX_AI_PARALLEL_TENDERS}` };
    }

    const promptError = validateGemAiPromptTemplate(body.prompt_template);
    if (promptError) {
        set.status = 400;
        return { error: promptError };
    }

    await updateGemAiAnalysisSettingById({
        batch_size: body.batch_size,
        parallel_count: body.parallel_count,
        prompt_template: body.prompt_template,
        updated_by: currentUser.id,
    });
    set.status = 200;
    return {
        message: "AI analysis settings saved",
        settings: toPublicGemAiAnalysisSettings(await getGemAiAnalysisSetting()),
    };
}
