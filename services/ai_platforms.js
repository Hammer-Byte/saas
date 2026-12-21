import { AUTHORITIES } from "../constants.js";
import { hasAuthority } from "../libs/app_page.js";
import {
    AI_MODULES,
    AI_PLATFORM_DEFS,
    callAiPlatform,
    listAiPlatformModels,
    parsePlatformModels,
} from "../libs/ai_platforms.js";
import { getAiModuleSettingByModule, upsertAiModuleSetting } from "../db/ai_module_settings.js";
import {
    getAiPlatformBySlug,
    getAllAiPlatforms,
    updateAiPlatformBySlug,
} from "../db/ai_platforms.js";
import { getCurrentUser } from "./authentication.js";
import { GEM_SCANNER_FEATURES, hasGemScannerAccess } from "./gem_scanner_access.js";

const MAX_MODELS = 50;

export function canUseAiPlatforms(currentUser) {
    if (!currentUser?.id) return false;
    if (currentUser.super_admin) return true;
    return hasAuthority(currentUser.authorities, AUTHORITIES.USE_PAGE_AI_PLATFORMS);
}

/** Who may pick the platform/model for a module (page admins, or the Scanner authority for GEM). */
function canSetModuleModel(currentUser, module) {
    if (canUseAiPlatforms(currentUser)) return true;
    return (
        module === AI_MODULES.GEM_TENDER_ANALYSIS &&
        hasGemScannerAccess(
            { authorities: currentUser?.authorities, super_admin: currentUser?.super_admin },
            GEM_SCANNER_FEATURES.AI_MODEL,
        )
    );
}

async function requireUser({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized" };
    }
    return { currentUser };
}

async function requireManager({ cookie, set }) {
    const gate = await requireUser({ cookie, set });
    if (gate.error) return gate;
    if (!canUseAiPlatforms(gate.currentUser)) {
        set.status = 403;
        return { error: "Missing authority" };
    }
    return gate;
}

/** Never sends the stored key to the browser; only a short hint. */
export function toPublicAiPlatform(platform) {
    const key = String(platform.api_key || "");
    return {
        id: platform.id,
        slug: platform.slug,
        name: platform.name,
        base_url: platform.base_url || "",
        default_base_url: AI_PLATFORM_DEFS[platform.slug]?.base_url || "",
        models: parsePlatformModels(platform.models),
        enabled: !!Number(platform.enabled),
        has_api_key: !!key,
        api_key_hint: key ? key.slice(-4) : "",
    };
}

export async function getAiPlatforms({ cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };
    set.status = 200;
    return { platforms: (await getAllAiPlatforms()).map(toPublicAiPlatform) };
}

export async function updateAiPlatform({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const existingPlatform = await getAiPlatformBySlug({ slug: params.slug });
    if (!existingPlatform) {
        set.status = 404;
        return { error: "AI platform not found" };
    }

    const baseUrl = String(body.base_url || "").trim().replace(/\/+$/, "");
    if (baseUrl && !/^https:\/\/[^\s]+$/i.test(baseUrl)) {
        set.status = 400;
        return { error: "API URL must start with https://" };
    }

    const models = [
        ...new Set(
            String(body.models || "")
                .split(/[\r\n,]+/)
                .map((item) => item.trim())
                .filter(Boolean),
        ),
    ];
    if (models.length > MAX_MODELS || models.some((model) => model.length > 128)) {
        set.status = 400;
        return { error: "Too many models, or a model name is too long" };
    }

    let apiKey;
    if (body.clear_api_key) {
        apiKey = null;
    } else if (String(body.api_key || "").trim()) {
        apiKey = String(body.api_key).trim().slice(0, 512);
    }

    await updateAiPlatformBySlug({
        slug: existingPlatform.slug,
        api_key: apiKey,
        base_url: baseUrl || null,
        models: JSON.stringify(models),
        enabled: !!body.enabled,
        updated_by: gate.currentUser.id,
    });
    const updatedPlatform = await getAiPlatformBySlug({ slug: existingPlatform.slug });
    set.status = 200;
    return { message: "AI platform saved", platform: toPublicAiPlatform(updatedPlatform) };
}

export async function testAiPlatform({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const existingPlatform = await getAiPlatformBySlug({ slug: params.slug });
    if (!existingPlatform) {
        set.status = 404;
        return { error: "AI platform not found" };
    }
    const model = String(body?.model || "").trim() || parsePlatformModels(existingPlatform.models)[0];
    try {
        const reply = await callAiPlatform({
            platform: existingPlatform,
            model,
            system: "You are a connectivity check.",
            user: "Reply with the single word OK.",
            maxTokens: 50,
        });
        set.status = 200;
        return { message: `Connected (${model}). Reply: ${String(reply).trim().slice(0, 80)}` };
    } catch (error) {
        set.status = 400;
        return { error: String(error?.message || error).slice(0, 400) };
    }
}

/** Lists models via the platform API using the typed key/URL when given, else the saved ones. */
export async function fetchAiPlatformModels({ params, body, cookie, set }) {
    const gate = await requireManager({ cookie, set });
    if (gate.error) return { error: gate.error };

    const existingPlatform = await getAiPlatformBySlug({ slug: params.slug });
    if (!existingPlatform) {
        set.status = 404;
        return { error: "AI platform not found" };
    }
    const typedBaseUrl = String(body?.base_url || "").trim().replace(/\/+$/, "");
    if (typedBaseUrl && !/^https:\/\/[^\s]+$/i.test(typedBaseUrl)) {
        set.status = 400;
        return { error: "API URL must start with https://" };
    }
    const typedKey = String(body?.api_key || "").trim();
    try {
        const models = await listAiPlatformModels({
            platform: {
                ...existingPlatform,
                api_key: typedKey || existingPlatform.api_key,
                base_url: typedBaseUrl || existingPlatform.base_url,
            },
        });
        set.status = 200;
        return { models, message: `Fetched ${models.length} model(s). Review the list, then Save.` };
    } catch (error) {
        set.status = 400;
        return { error: String(error?.message || error).slice(0, 400) };
    }
}

/** Platforms a module can choose from (enabled, key set) plus the module's current choice. */
export async function loadAiPlatformOptions({ module }) {
    const platforms = (await getAllAiPlatforms())
        .filter((platform) => Number(platform.enabled) && String(platform.api_key || "").trim())
        .map((platform) => ({
            slug: platform.slug,
            name: platform.name,
            models: parsePlatformModels(platform.models),
        }));
    const setting = module ? await getAiModuleSettingByModule({ module }) : null;
    return {
        platforms,
        selected: setting ? { platform_slug: setting.platform_slug, model: setting.model } : null,
    };
}

export async function getAiPlatformOptions({ query, cookie, set }) {
    const gate = await requireUser({ cookie, set });
    if (gate.error) return { error: gate.error };
    set.status = 200;
    return await loadAiPlatformOptions({ module: String(query?.module || "") });
}

export async function updateAiModuleSetting({ params, body, cookie, set }) {
    const gate = await requireUser({ cookie, set });
    if (gate.error) return { error: gate.error };

    const module = String(params.module || "");
    if (!Object.values(AI_MODULES).includes(module)) {
        set.status = 404;
        return { error: "Unknown AI module" };
    }
    if (!canSetModuleModel(gate.currentUser, module)) {
        set.status = 403;
        return { error: "Missing authority" };
    }

    const platform = await getAiPlatformBySlug({ slug: body.platform_slug });
    if (!platform || !Number(platform.enabled)) {
        set.status = 400;
        return { error: "Choose an enabled AI platform" };
    }
    if (!String(platform.api_key || "").trim()) {
        set.status = 400;
        return { error: `${platform.name} has no API key yet. Add it under Configuration → AI → Platforms.` };
    }
    const model = String(body.model || "").trim();
    if (!parsePlatformModels(platform.models).includes(model)) {
        set.status = 400;
        return { error: "Choose one of the platform's listed models" };
    }

    await upsertAiModuleSetting({
        module,
        platform_slug: platform.slug,
        model,
        updated_by: gate.currentUser.id,
    });
    set.status = 200;
    return { message: "AI model saved", selected: { platform_slug: platform.slug, model } };
}
