(() => {
    const openBtn = document.getElementById("gem-tender-ai-open-preview-btn");
    if (!openBtn) return;

    const tabAlertEl = document.getElementById("gem-tender-ai-alert");
    const previewAlertEl = document.getElementById("gem-tender-ai-preview-alert");
    const templateEl = document.getElementById("gem-ai-prompt-template");
    const finalEl = document.getElementById("gem-ai-final-prompt");
    const finalMetaEl = document.getElementById("gem-ai-final-meta");
    let bidText = "";
    let scopeText = "";

    // Same single-pass replacement as the server, so tender text containing a placeholder is left alone.
    function renderFinalPrompt() {
        const values = { "${bid}": bidText, "${scope_documents}": scopeText };
        const text = templateEl.value.replace(/\$\{(?:bid|scope_documents)\}/g, (token) => values[token]);
        finalEl.value = text;
        const missing = ["${bid}", "${scope_documents}"].filter((token) => !templateEl.value.includes(token));
        finalMetaEl.textContent = missing.length
            ? `Missing ${missing.join(" and ")} in the prompt — the run will be refused.`
            : `${text.length.toLocaleString()} characters.`;
    }
    templateEl.addEventListener("input", renderFinalPrompt);
    const runBtn = document.getElementById("gem-tender-ai-run-btn");
    const modalEl = document.getElementById("gem-tender-ai-preview-modal");
    const tenderId = openBtn.dataset.tenderId;

    const savedResult = sessionStorage.getItem("gem-tender-ai-run-result");
    if (savedResult) {
        sessionStorage.removeItem("gem-tender-ai-run-result");
        try {
            const { type, message } = JSON.parse(savedResult);
            window.showAlert(tabAlertEl, message, type);
        } catch {
            // ignore malformed value
        }
    }

    openBtn.addEventListener("click", async () => {
        openBtn.disabled = true;
        openBtn.textContent = "Loading…";
        window.hideAlert(tabAlertEl);

        try {
            const response = await fetch(`/api/gem-ai-analysis/tenders/${tenderId}/preview`);
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                window.showAlert(tabAlertEl, data.error || "Could not load preview", "danger");
                openBtn.disabled = false;
                openBtn.textContent = openBtn.textContent.includes("Re-run") ? "Re-run AI analysis" : "Run AI analysis";
                return;
            }
            bidText = data.bid_text || "";
            scopeText = data.scope_documents_text || "";
            templateEl.value = data.prompt_template || "";
            renderFinalPrompt();
            window.hideAlert(previewAlertEl);
            runBtn.disabled = false;
            runBtn.textContent = "Run analysis";
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        } catch {
            window.showAlert(tabAlertEl, "Network error. Please try again.", "danger");
        } finally {
            openBtn.disabled = false;
            openBtn.textContent = openBtn.dataset.originalLabel || openBtn.textContent;
        }
    });

    openBtn.dataset.originalLabel = openBtn.textContent.trim();

    runBtn.addEventListener("click", async () => {
        runBtn.disabled = true;
        runBtn.textContent = "Analysing…";
        window.hideAlert(previewAlertEl);

        try {
            const response = await fetch(`/api/gem-ai-analysis/tenders/${tenderId}`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ prompt_template: templateEl.value }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                window.showAlert(previewAlertEl, data.error || "AI analysis failed", "danger");
                runBtn.disabled = false;
                runBtn.textContent = "Run analysis";
                return;
            }
            sessionStorage.setItem(
                "gem-tender-ai-run-result",
                JSON.stringify({
                    type: data.action_applied ? "success" : "warning",
                    message: `AI analysis done. ${data.action_message || ""}`.trim(),
                }),
            );
            window.location.reload();
        } catch {
            window.showAlert(previewAlertEl, "Network error. Please try again.", "danger");
            runBtn.disabled = false;
            runBtn.textContent = "Run analysis";
        }
    });
})();
