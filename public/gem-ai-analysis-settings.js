(() => {
    const options = window.__GEM_AI_MODEL__;
    const settings = window.__GEM_AI_SETTINGS__;
    const form = document.getElementById("gem-ai-settings-form");
    if (!options || !settings || !form) return;

    const platformSelect = document.getElementById("gem-ai-platform");
    const modelSelect = document.getElementById("gem-ai-model");
    const parallelInput = document.getElementById("gem-ai-parallel");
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

    parallelInput.value = settings.parallel_count;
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
            "Enable a platform and add its API key under Configuration → AI → Platforms. The scan's AI scope check needs one.",
            "warning",
        );
    } else if (!selected) {
        window.showAlert(alertEl, "No model chosen yet — pick one and Save before scanning.", "warning");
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

    async function saveSettings() {
        await put("/api/gem-ai-analysis/settings", {
            parallel_count: Number(parallelInput.value),
            prompt_template: promptInput.value,
        });
        if (platforms.length) {
            await put("/api/ai-platforms/modules/gem_tender_analysis", {
                platform_slug: platformSelect.value,
                model: modelSelect.value,
            });
        }
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert(alertEl);
        saveButton.disabled = true;
        try {
            await saveSettings();
            window.showAlert(alertEl, "AI analysis settings saved.", "success");
        } catch (error) {
            window.showAlert(alertEl, error.message);
        } finally {
            saveButton.disabled = false;
        }
    });
})();
