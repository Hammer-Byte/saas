(() => {
    const button = document.getElementById("gem-tender-ai-run-btn");
    if (!button) return;
    const alertEl = document.getElementById("gem-tender-ai-alert");

    const savedResult = sessionStorage.getItem("gem-tender-ai-run-result");
    if (savedResult) {
        sessionStorage.removeItem("gem-tender-ai-run-result");
        try {
            const { type, message } = JSON.parse(savedResult);
            window.showAlert(alertEl, message, type);
        } catch {
            // ignore malformed value
        }
    }

    button.addEventListener("click", async () => {
        const originalLabel = button.textContent.trim();
        button.disabled = true;
        button.textContent = "Analysing…";
        window.hideAlert(alertEl);
        try {
            const response = await fetch(`/api/gem-ai-analysis/tenders/${button.dataset.tenderId}`, {
                method: "POST",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                window.showAlert(alertEl, data.error || "AI analysis failed", "danger");
                button.disabled = false;
                button.textContent = originalLabel;
                return;
            }
            // Show the outcome of the action once, after the reload.
            sessionStorage.setItem(
                "gem-tender-ai-run-result",
                JSON.stringify({
                    type: data.action_applied ? "success" : "warning",
                    message: `AI analysis done. ${data.action_message || ""}`.trim(),
                }),
            );
            window.location.reload();
        } catch {
            window.showAlert(alertEl, "Network error. Please try again.", "danger");
            button.disabled = false;
            button.textContent = originalLabel;
        }
    });
})();
