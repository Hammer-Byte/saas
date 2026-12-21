(() => {
    const options = window.__GEM_AI_MODEL__;
    const settings = window.__GEM_AI_SETTINGS__;
    const form = document.getElementById("gem-ai-settings-form");
    if (!options || !settings || !form) return;

    const platformSelect = document.getElementById("gem-ai-platform");
    const modelSelect = document.getElementById("gem-ai-model");
    const enabledInput = document.getElementById("gem-ai-enabled");
    const applyActionInput = document.getElementById("gem-ai-apply-action");
    const batchSizeInput = document.getElementById("gem-ai-batch-size");
    const endsFromInput = document.getElementById("gem-ai-ends-from");
    const endsWithinInput = document.getElementById("gem-ai-ends-within");
    const promptInput = document.getElementById("gem-ai-prompt-template");
    const promptResetButton = document.getElementById("gem-ai-prompt-reset-btn");
    const saveButton = document.getElementById("gem-ai-settings-save-btn");
    const alertEl = document.getElementById("gem-ai-settings-alert");
    const platforms = options.platforms || [];
    const selected = options.selected;

    function fillModels(slug, selectedModel) {
        const platform = platforms.find((item) => item.slug === slug);
        modelSelect.replaceChildren(
            ...(platform?.models || []).map((model) => new Option(model, model, false, model === selectedModel)),
        );
    }

    enabledInput.checked = !!settings.enabled;
    applyActionInput.checked = !!settings.apply_action;
    batchSizeInput.value = settings.batch_size;
    endsFromInput.value = settings.ends_from_days;
    endsWithinInput.value = settings.ends_within_days;
    promptInput.value = settings.prompt_template;
    promptResetButton.addEventListener("click", () => {
        promptInput.value = settings.default_prompt_template;
    });

    if (platforms.length) {
        platformSelect.replaceChildren(
            ...platforms.map(
                (platform) =>
                    new Option(platform.name, platform.slug, false, platform.slug === selected?.platform_slug),
            ),
        );
        fillModels(platformSelect.value, selected?.model);
        platformSelect.addEventListener("change", () => fillModels(platformSelect.value, ""));
    } else {
        platformSelect.replaceChildren(new Option("No platform is ready", ""));
        platformSelect.disabled = true;
        modelSelect.disabled = true;
    }
    if (!platforms.length) {
        window.showAlert(
            alertEl,
            "Enable a platform and add its API key under Configuration → AI → Platforms. The hourly job stays paused until then.",
            "warning",
        );
    } else if (!selected) {
        window.showAlert(alertEl, "No model chosen yet — the hourly job stays paused until you save one.", "warning");
    }

    async function put(url, body) {
        const response = await fetch(url, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not save");
        return data;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert(alertEl);
        saveButton.disabled = true;
        try {
            await put("/api/gem-ai-analysis/settings", {
                enabled: enabledInput.checked,
                apply_action: applyActionInput.checked,
                batch_size: Number(batchSizeInput.value),
                ends_from_days: Number(endsFromInput.value),
                ends_within_days: Number(endsWithinInput.value),
                prompt_template: promptInput.value,
            });
            if (platforms.length) {
                await put("/api/ai-platforms/modules/gem_tender_analysis", {
                    platform_slug: platformSelect.value,
                    model: modelSelect.value,
                });
            }
            window.showAlert(alertEl, "AI analysis settings saved.", "success");
        } catch (error) {
            window.showAlert(alertEl, error.message);
        } finally {
            saveButton.disabled = false;
        }
    });
})();
