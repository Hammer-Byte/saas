import { t } from "elysia";
import {
    fetchAiPlatformModels,
    getAiPlatformOptions,
    getAiPlatforms,
    testAiPlatform,
    updateAiModuleSetting,
    updateAiPlatform,
} from "../../services/ai_platforms.js";

export default function (app) {
    return app
        .get("/platforms", getAiPlatforms, {
            detail: { tags: ["AI Platforms"], summary: "List AI platforms (keys are never returned)" },
        })
        .patch("/platforms/:slug", updateAiPlatform, {
            params: t.Object({ slug: t.String({ minLength: 1, maxLength: 32 }) }),
            body: t.Object({
                api_key: t.Optional(t.String({ maxLength: 512 })),
                clear_api_key: t.Optional(t.Boolean()),
                base_url: t.String({ maxLength: 255 }),
                models: t.String({ maxLength: 8000 }),
                enabled: t.Boolean(),
            }),
            detail: { tags: ["AI Platforms"], summary: "Update an AI platform's configuration" },
        })
        .post("/platforms/:slug/test", testAiPlatform, {
            params: t.Object({ slug: t.String({ minLength: 1, maxLength: 32 }) }),
            body: t.Object({ model: t.Optional(t.String({ maxLength: 128 })) }),
            detail: { tags: ["AI Platforms"], summary: "Send a tiny test prompt to a platform" },
        })
        .post("/platforms/:slug/models", fetchAiPlatformModels, {
            params: t.Object({ slug: t.String({ minLength: 1, maxLength: 32 }) }),
            body: t.Object({
                api_key: t.Optional(t.String({ maxLength: 512 })),
                base_url: t.Optional(t.String({ maxLength: 255 })),
            }),
            detail: { tags: ["AI Platforms"], summary: "Fetch the platform's available models" },
        })
        .get("/options", getAiPlatformOptions, {
            query: t.Object({ module: t.Optional(t.String({ maxLength: 64 })) }),
            detail: {
                tags: ["AI Platforms"],
                summary: "Usable platforms/models and the current choice for a module",
            },
        })
        .put("/modules/:module", updateAiModuleSetting, {
            params: t.Object({ module: t.String({ minLength: 1, maxLength: 64 }) }),
            body: t.Object({
                platform_slug: t.String({ minLength: 1, maxLength: 32 }),
                model: t.String({ minLength: 1, maxLength: 128 }),
            }),
            detail: { tags: ["AI Platforms"], summary: "Choose the platform and model for a module" },
        });
}
