(() => {
    const options = window.__GEM_AI_MODEL__;
    const settings = window.__GEM_AI_SETTINGS__;
    const form = document.getElementById("gem-ai-settings-form");
    if (!options || !settings || !form) return;

    const platformSelect = document.getElementById("gem-ai-platform");
    const modelSelect = document.getElementById("gem-ai-model");
    const batchSizeInput = document.getElementById("gem-ai-batch-size");
    const parallelInput = document.getElementById("gem-ai-parallel");
    const dateFromInput = document.getElementById("gem-ai-date-from");
    const dateToInput = document.getElementById("gem-ai-date-to");
    const categoriesSelect = document.getElementById("gem-ai-categories");
    const scanButton = document.getElementById("gem-ai-scan-btn");
    const runAsSelect = document.getElementById("gem-ai-run-as");
    const categoriesClearButton = document.getElementById("gem-ai-categories-clear-btn");
    const categoriesHint = document.getElementById("gem-ai-categories-hint");
    const scanPage = window.__GEM_AI_SCAN__ || {};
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

    batchSizeInput.value = settings.batch_size;
    parallelInput.value = settings.parallel_count;
    dateFromInput.value = scanPage.defaults?.start || "";
    dateToInput.value = scanPage.defaults?.end || "";
    categoriesSelect.replaceChildren(
        ...(scanPage.categories || []).map(
            (category) => new Option(category.active ? category.name : `${category.name} (inactive)`, category.id),
        ),
    );
    // Nothing selected: categories are not considered at all. Something selected: only tenders in those categories.
    function showCategoryChoice() {
        const count = categoriesSelect.selectedOptions.length;
        categoriesClearButton.classList.toggle("d-none", !count);
        categoriesHint.textContent = count
            ? `Only tenders in the ${count} selected categor${count === 1 ? "y" : "ies"} are scanned.`
            : "None selected: categories are ignored and tenders of any category (or none) are scanned. Ctrl/Cmd-click to pick several.";
    }
    categoriesSelect.addEventListener("change", showCategoryChoice);
    categoriesClearButton.addEventListener("click", () => {
        categoriesSelect.selectedIndex = -1;
        showCategoryChoice();
    });
    showCategoryChoice();
    runAsSelect.replaceChildren(
        ...(scanPage.runAsUsers || []).map(
            (user) => new Option(user.name, user.id, false, Number(user.id) === Number(scanPage.currentUserId)),
        ),
    );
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
            "Enable a platform and add its API key under Configuration → AI → Platforms. Scanning needs one.",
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
            batch_size: Number(batchSizeInput.value),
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

    // Scan saves what is on screen first, so the run always uses the platform / model / prompt you see.
    scanButton.addEventListener("click", async () => {
        window.hideAlert(alertEl);
        const dateFrom = dateFromInput.value;
        const dateTo = dateToInput.value;
        if (!dateFrom || !dateTo) {
            window.showAlert(alertEl, "Choose the bid end dates From and To.");
            return;
        }
        if (dateFrom > dateTo) {
            window.showAlert(alertEl, "From date must be on or before the To date.");
            return;
        }
        if (!platforms.length) {
            window.showAlert(alertEl, "Enable a platform and add its API key first.", "warning");
            return;
        }
        scanButton.disabled = true;
        saveButton.disabled = true;
        try {
            await saveSettings();
            const response = await fetch("/api/gem-ai-analysis/scan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    date_from: dateFrom,
                    date_to: dateTo,
                    count: Number(batchSizeInput.value),
                    run_as_user_id: Number(runAsSelect.value) || undefined,
                    tender_category_ids: Array.from(categoriesSelect.selectedOptions).map((option) =>
                        Number(option.value),
                    ),
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "Could not start the scan");
            window.showAlert(alertEl, data.message || "AI analysis scan started.", "success");
        } catch (error) {
            window.showAlert(alertEl, error.message);
        } finally {
            scanButton.disabled = false;
            saveButton.disabled = false;
        }
    });
})();
