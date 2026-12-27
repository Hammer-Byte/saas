(() => {
    const form = document.getElementById("gem-auto-scan-form");
    if (!form) return;
    const enabledInput = document.getElementById("gem-auto-scan-enabled");
    const hoursInput = document.getElementById("gem-auto-scan-hours");
    const parallelInput = document.getElementById("gem-scan-parallel");
    const runAsSelect = document.getElementById("gem-auto-scan-run-as");
    const saveButton = document.getElementById("gem-auto-scan-save-btn");
    const statusEl = document.getElementById("gem-auto-scan-status");
    const alertEl = document.getElementById("gem-auto-scan-alert");

    function fillRunAs(savedUserId) {
        const scanPage = window.__GEM_SCAN_PAGE__ || {};
        const users = scanPage.runAsUsers || [];
        const wanted = Number(savedUserId) || Number(scanPage.currentUserId);
        runAsSelect.replaceChildren(
            ...users.map((user) => new Option(user.name, user.id, false, Number(user.id) === wanted)),
        );
        runAsSelect.disabled = users.length < 2;
    }

    function show(settings) {
        fillRunAs(settings.run_as_user_id);
        enabledInput.checked = settings.enabled;
        hoursInput.value = settings.interval_hours;
        if (settings.parallel_browsers) parallelInput.value = settings.parallel_browsers;
        const when = (ms) => (ms ? window.getReadableDate("DD/MM/YYYY HH:mm", window.getIstDateTime(new Date(ms))) : "");
        statusEl.textContent = !settings.enabled
            ? "Off: scans only run when you press Scan GeM."
            : [
                  settings.last_started_ms ? `Last run ${when(settings.last_started_ms)}` : "Not run yet, starts within a minute",
                  settings.next_run_ms ? `next ${when(settings.next_run_ms)}` : "",
              ]
                  .filter(Boolean)
                  .join(" · ");
    }

    async function load() {
        const response = await fetch("/api/gem-scanner/auto-scan", { credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not load the automatic scan settings");
        show(data.settings);
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert(alertEl);
        saveButton.disabled = true;
        try {
            const response = await fetch("/api/gem-scanner/auto-scan", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    enabled: enabledInput.checked,
                    interval_hours: Number(hoursInput.value),
                    parallel_browsers: Number(parallelInput.value),
                    ...(runAsSelect.value ? { run_as_user_id: Number(runAsSelect.value) } : {}),
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "Could not save");
            show(data.settings);
            window.showAlert(alertEl, data.message, "success");
        } catch (error) {
            window.showAlert(alertEl, error.message);
        } finally {
            saveButton.disabled = false;
        }
    });

    load().catch((error) => window.showAlert(alertEl, error.message));
})();
