(() => {
    const pageAlert = document.getElementById("ai-platforms-alert");

    function readForm(form) {
        const slug = form.dataset.slug;
        const field = (name) => document.getElementById(`ai-platform-${name}-${slug}`);
        return {
            slug,
            alertEl: document.getElementById(`ai-platform-alert-${slug}`),
            enabled: field("enabled"),
            key: field("key"),
            clear: field("clear"),
            url: field("url"),
            models: field("models"),
        };
    }

    async function send(url, method, body) {
        const response = await fetch(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Request failed");
        return data;
    }

    for (const form of document.querySelectorAll(".ai-platform-form")) {
        const parts = readForm(form);

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            hideAlert(parts.alertEl);
            const payload = {
                base_url: parts.url.value.trim(),
                models: parts.models.value,
                enabled: parts.enabled.checked,
            };
            if (parts.key.value.trim()) payload.api_key = parts.key.value.trim();
            if (parts.clear?.checked) payload.clear_api_key = true;
            try {
                await send(`/api/ai-platforms/platforms/${parts.slug}`, "PATCH", payload);
                window.location.reload();
            } catch (error) {
                showAlert(parts.alertEl, error.message);
            }
        });

        form.querySelector(".ai-platform-fetch-btn")?.addEventListener("click", async (event) => {
            const button = event.currentTarget;
            hideAlert(parts.alertEl);
            button.disabled = true;
            try {
                const payload = { base_url: parts.url.value.trim() };
                if (parts.key.value.trim()) payload.api_key = parts.key.value.trim();
                const data = await send(`/api/ai-platforms/platforms/${parts.slug}/models`, "POST", payload);
                parts.models.value = data.models.join("\n");
                showAlert(parts.alertEl, data.message, "success");
            } catch (error) {
                showAlert(parts.alertEl, error.message);
            } finally {
                button.disabled = false;
            }
        });

        form.querySelector(".ai-platform-test-btn")?.addEventListener("click", async (event) => {
            const button = event.currentTarget;
            hideAlert(parts.alertEl);
            button.disabled = true;
            try {
                const data = await send(`/api/ai-platforms/platforms/${parts.slug}/test`, "POST", {});
                showAlert(parts.alertEl, data.message, "success");
            } catch (error) {
                showAlert(parts.alertEl, error.message);
            } finally {
                button.disabled = false;
            }
        });
    }
})();
