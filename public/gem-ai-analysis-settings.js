(() => {
    const options = window.__GEM_AI_MODEL__;
    const form = document.getElementById("gem-ai-model-form");
    if (!options || !form) return;

    const platformSelect = document.getElementById("gem-ai-platform");
    const modelSelect = document.getElementById("gem-ai-model");
    const saveButton = document.getElementById("gem-ai-model-save-btn");
    const alertEl = document.getElementById("gem-ai-model-alert");
    const platforms = options.platforms || [];

    function fillModels(slug, selectedModel) {
        const platform = platforms.find((item) => item.slug === slug);
        modelSelect.replaceChildren(
            ...(platform?.models || []).map((model) => new Option(model, model, false, model === selectedModel)),
        );
    }

    if (!platforms.length) {
        platformSelect.replaceChildren(new Option("No platform is ready", ""));
        modelSelect.replaceChildren();
        platformSelect.disabled = true;
        modelSelect.disabled = true;
        saveButton.disabled = true;
        window.showAlert(
            alertEl,
            "Enable a platform and add its API key under AI Platforms first.",
            "warning",
        );
        return;
    }

    const selected = options.selected;
    platformSelect.replaceChildren(
        ...platforms.map(
            (platform) =>
                new Option(platform.name, platform.slug, false, platform.slug === selected?.platform_slug),
        ),
    );
    fillModels(platformSelect.value, selected?.model);
    if (!selected) {
        window.showAlert(alertEl, "No model chosen yet — AI analysis is paused until you save one.", "warning");
    }

    platformSelect.addEventListener("change", () => fillModels(platformSelect.value, ""));

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert(alertEl);
        saveButton.disabled = true;
        try {
            const response = await fetch("/api/ai-platforms/modules/gem_tender_analysis", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ platform_slug: platformSelect.value, model: modelSelect.value }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "Could not save");
            window.showAlert(alertEl, "AI model saved.", "success");
        } catch (error) {
            window.showAlert(alertEl, error.message);
        } finally {
            saveButton.disabled = false;
        }
    });
})();
