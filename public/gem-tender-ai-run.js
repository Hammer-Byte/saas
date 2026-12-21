(() => {
    const button = document.getElementById("gem-tender-ai-run-btn");
    if (!button) return;
    const alertEl = document.getElementById("gem-tender-ai-alert");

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
            window.location.reload();
        } catch {
            window.showAlert(alertEl, "Network error. Please try again.", "danger");
            button.disabled = false;
            button.textContent = originalLabel;
        }
    });
})();
