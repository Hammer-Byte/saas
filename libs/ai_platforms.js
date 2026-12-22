import { logger } from "@hammerbyte/utils";
import { getAiModuleSettingByModule } from "../db/ai_module_settings.js";
import { getAiPlatformBySlug } from "../db/ai_platforms.js";

/** Modules that pick a platform + model on the Scanner (or other) pages. */
export const AI_MODULES = {
    GEM_TENDER_ANALYSIS: "gem_tender_analysis",
};

/** `adapter` selects the wire format; `tokenParam` is the output-limit field name. */
export const AI_PLATFORM_DEFS = {
    claude: { adapter: "anthropic", base_url: "https://api.anthropic.com" },
    gemini: { adapter: "gemini", base_url: "https://generativelanguage.googleapis.com" },
    grok: { adapter: "openai", base_url: "https://api.x.ai/v1", tokenParam: "max_completion_tokens" },
    openai: { adapter: "openai", base_url: "https://api.openai.com/v1", tokenParam: "max_completion_tokens" },
    deepseek: { adapter: "openai", base_url: "https://api.deepseek.com", tokenParam: "max_tokens" },
};

export function parsePlatformModels(value) {
    try {
        const parsed = JSON.parse(String(value || "[]"));
        return Array.isArray(parsed)
            ? parsed.map((item) => String(item || "").trim()).filter(Boolean)
            : [];
    } catch {
        return [];
    }
}

function trimBase(url) {
    return String(url || "").trim().replace(/\/+$/, "");
}

const RATE_LIMIT_RETRIES = 5;
const RETRYABLE_STATUSES = new Set([429, 503, 529]);

/** Waits out a rate limit: the platform's retry-after if it sends one, else 15s, 30s, 60s… (max 90s). */
function retryDelayMs(response, attempt) {
    const seconds = Number(response.headers.get("retry-after"));
    const base = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 15000 * 2 ** attempt;
    return Math.min(base, 90000) + Math.floor(Math.random() * 2000);
}

async function postJson(url, headers, body) {
    for (let attempt = 0; ; attempt++) {
        const response = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json", ...headers },
            body: JSON.stringify(body),
        });
        if (response.ok) return await response.json();
        if (RETRYABLE_STATUSES.has(response.status) && attempt < RATE_LIMIT_RETRIES) {
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs(response, attempt)));
            continue;
        }
        throw new Error(`HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
    }
}

async function getJson(url, headers) {
    const response = await fetch(url, { method: "GET", headers });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
    }
    return await response.json();
}

async function callAnthropic({ base, apiKey, model, system, user, maxTokens }) {
    const payload = await postJson(
        `${base}/v1/messages`,
        { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        { model, max_tokens: maxTokens, ...(system ? { system } : {}), messages: [{ role: "user", content: user }] },
    );
    const text = (payload?.content || [])
        .filter((block) => block?.type === "text")
        .map((block) => block.text)
        .join("");
    return {
        text,
        truncated: payload?.stop_reason === "max_tokens",
        input_tokens: payload?.usage?.input_tokens ?? null,
        output_tokens: payload?.usage?.output_tokens ?? null,
    };
}

async function callOpenAiCompatible({ base, apiKey, model, system, user, maxTokens, json, tokenParam }) {
    const payload = await postJson(
        `${base}/chat/completions`,
        { authorization: `Bearer ${apiKey}` },
        {
            model,
            [tokenParam]: maxTokens,
            messages: [
                ...(system ? [{ role: "system", content: system }] : []),
                { role: "user", content: user },
            ],
            ...(json ? { response_format: { type: "json_object" } } : {}),
        },
    );
    return {
        text: String(payload?.choices?.[0]?.message?.content || ""),
        truncated: payload?.choices?.[0]?.finish_reason === "length",
        input_tokens: payload?.usage?.prompt_tokens ?? null,
        output_tokens: payload?.usage?.completion_tokens ?? null,
    };
}

async function callGemini({ base, apiKey, model, system, user, maxTokens, json }) {
    const payload = await postJson(
        `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        { "x-goog-api-key": apiKey },
        {
            ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: {
                maxOutputTokens: maxTokens,
                ...(json ? { responseMimeType: "application/json" } : {}),
            },
        },
    );
    return {
        text: (payload?.candidates?.[0]?.content?.parts || []).map((part) => part?.text || "").join(""),
        truncated: payload?.candidates?.[0]?.finishReason === "MAX_TOKENS",
        input_tokens: payload?.usageMetadata?.promptTokenCount ?? null,
        output_tokens: payload?.usageMetadata?.candidatesTokenCount ?? null,
    };
}

function platformAccess(platform) {
    const def = AI_PLATFORM_DEFS[platform?.slug];
    if (!def) throw new Error("Unknown AI platform");
    const apiKey = String(platform.api_key || "").trim();
    if (!apiKey) throw new Error(`${platform.name} has no API key configured`);
    return { def, apiKey, base: trimBase(platform.base_url) || def.base_url };
}

/** Non-chat models some OpenAI-style endpoints also list. */
const NON_CHAT_MODEL = /embed|whisper|tts|dall-e|moderation|davinci|babbage|realtime|audio|transcribe|image|search-preview/i;

/** Asks the platform which models the key can use. Throws on missing config or HTTP errors. */
export async function listAiPlatformModels({ platform }) {
    const { def, apiKey, base } = platformAccess(platform);
    let ids;
    if (def.adapter === "anthropic") {
        const payload = await getJson(`${base}/v1/models?limit=100`, {
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
        });
        ids = (payload?.data || []).map((item) => item?.id);
    } else if (def.adapter === "gemini") {
        const payload = await getJson(`${base}/v1beta/models?pageSize=1000`, {
            "x-goog-api-key": apiKey,
        });
        ids = (payload?.models || [])
            .filter((item) => (item?.supportedGenerationMethods || []).includes("generateContent"))
            .map((item) => String(item?.name || "").replace(/^models\//, ""));
    } else {
        const payload = await getJson(`${base}/models`, { authorization: `Bearer ${apiKey}` });
        ids = (payload?.data || [])
            .map((item) => item?.id)
            .filter((id) => !NON_CHAT_MODEL.test(String(id || "")));
    }
    return [...new Set(ids.map((id) => String(id || "").trim()).filter(Boolean))].sort();
}

/** Calls one platform row (AI_PLATFORMS) with a model. Throws on missing config or HTTP errors. */
export async function callAiPlatform({
    platform,
    model,
    system = "",
    user,
    maxTokens = 1500,
    json = false,
}) {
    const { def, apiKey, base } = platformAccess(platform);
    if (!String(model || "").trim()) throw new Error("No model selected");
    const args = {
        base,
        apiKey,
        model: String(model).trim(),
        system,
        user,
        maxTokens,
        json,
        tokenParam: def.tokenParam,
    };
    if (def.adapter === "anthropic") return await callAnthropic(args);
    if (def.adapter === "gemini") return await callGemini(args);
    return await callOpenAiCompatible(args);
}

/** Resolves the platform + model chosen for a module; null when unset, disabled or keyless. */
export async function resolveAiModule(module) {
    const setting = await getAiModuleSettingByModule({ module });
    if (!setting) return null;
    const platform = await getAiPlatformBySlug({ slug: setting.platform_slug });
    if (!platform || !Number(platform.enabled) || !String(platform.api_key || "").trim()) {
        return null;
    }
    return { platform, model: setting.model };
}

/** Runs a prompt with the module's chosen platform/model. Returns null when not configured. */
export async function runAiModulePrompt({ module, system, user, maxTokens, json = false }) {
    const resolved = await resolveAiModule(module);
    if (!resolved) {
        logger.info(`ai module ${module}: no usable platform/model configured`);
        return null;
    }
    const result = await callAiPlatform({
        platform: resolved.platform,
        model: resolved.model,
        system,
        user,
        maxTokens,
        json,
    });
    return {
        text: result.text,
        truncated: !!result.truncated,
        platform_slug: resolved.platform.slug,
        model: resolved.model,
        input_tokens: result.input_tokens,
        output_tokens: result.output_tokens,
    };
}
