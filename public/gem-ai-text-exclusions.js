(() => {
    const listEl = document.getElementById("gem-ai-exclusions-list");
    if (!listEl) return;
    const emptyEl = document.getElementById("gem-ai-exclusions-empty");
    const alertEl = document.getElementById("gem-ai-exclusions-alert");
    const addButton = document.getElementById("gem-ai-exclusion-add-btn");
    const defaultsButton = document.getElementById("gem-ai-exclusion-defaults-btn");
    const modalEl = document.getElementById("gem-ai-exclusion-modal");
    const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
    const form = document.getElementById("gem-ai-exclusion-form");
    const formAlert = document.getElementById("gem-ai-exclusion-form-alert");
    const titleEl = document.getElementById("gem-ai-exclusion-modal-title");
    const nameInput = document.getElementById("gem-ai-exclusion-name");
    const patternInput = document.getElementById("gem-ai-exclusion-pattern");
    const flagsInput = document.getElementById("gem-ai-exclusion-flags");
    const activeInput = document.getElementById("gem-ai-exclusion-active");
    const saveButton = document.getElementById("gem-ai-exclusion-save-btn");
    const sampleInput = document.getElementById("gem-ai-exclusion-sample");
    const testButton = document.getElementById("gem-ai-exclusion-test-btn");
    const testSummary = document.getElementById("gem-ai-exclusion-test-summary");
    const testOutput = document.getElementById("gem-ai-exclusion-test-output");

    let exclusions = [];
    let editingId = null;

    async function request(url, method, body) {
        const response = await fetch(url, {
            method,
            credentials: "same-origin",
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Request failed");
        return data;
    }

    function render() {
        emptyEl.classList.toggle("d-none", exclusions.length > 0);
        listEl.replaceChildren(
            ...exclusions.map((rule) => {
                const row = document.createElement("tr");
                row.innerHTML = `
                    <td>${window.escapeHtml(rule.name)}</td>
                    <td><code class="small text-break">${window.escapeHtml(rule.pattern.length > 120 ? `${rule.pattern.slice(0, 120)}…` : rule.pattern)}</code></td>
                    <td><code>${window.escapeHtml(rule.flags)}</code></td>
                    <td><span class="badge text-bg-${rule.active ? "success" : "secondary"}">${rule.active ? "Active" : "Off"}</span></td>
                    <td class="text-end text-nowrap">
                        <button type="button" class="btn btn-outline-secondary btn-sm" data-action="toggle">${rule.active ? "Turn off" : "Turn on"}</button>
                        <button type="button" class="btn btn-outline-secondary btn-sm" data-action="edit">Edit</button>
                        <button type="button" class="btn btn-outline-danger btn-sm" data-action="delete">Delete</button>
                    </td>`;
                row.dataset.id = rule.id;
                return row;
            }),
        );
    }

    async function load() {
        try {
            exclusions = (await request("/api/gem-ai-analysis/exclusions", "GET")).exclusions;
            render();
        } catch (error) {
            window.showAlert(alertEl, error.message);
        }
    }

    function openModal(rule) {
        editingId = rule?.id ?? null;
        titleEl.textContent = rule ? "Edit rule" : "Add rule";
        nameInput.value = rule?.name || "";
        patternInput.value = rule?.pattern || "";
        flagsInput.value = rule?.flags ?? "gm";
        activeInput.checked = rule ? rule.active : true;
        window.hideAlert(formAlert);
        modal.show();
    }

    addButton.addEventListener("click", () => openModal(null));

    defaultsButton.addEventListener("click", async () => {
        window.hideAlert(alertEl);
        defaultsButton.disabled = true;
        try {
            const data = await request("/api/gem-ai-analysis/exclusions/defaults", "POST");
            exclusions = data.exclusions;
            render();
            window.showAlert(alertEl, data.message, "success");
        } catch (error) {
            window.showAlert(alertEl, error.message);
        } finally {
            defaultsButton.disabled = false;
        }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert(formAlert);
        const body = {
            name: nameInput.value.trim(),
            pattern: patternInput.value,
            flags: flagsInput.value.trim(),
            active: activeInput.checked,
        };
        saveButton.disabled = true;
        try {
            if (editingId) await request(`/api/gem-ai-analysis/exclusions/${editingId}`, "PUT", body);
            else await request("/api/gem-ai-analysis/exclusions", "POST", body);
            modal.hide();
            await load();
        } catch (error) {
            window.showAlert(formAlert, error.message);
        } finally {
            saveButton.disabled = false;
        }
    });

    listEl.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;
        const rule = exclusions.find((item) => item.id === Number(button.closest("tr").dataset.id));
        if (!rule) return;
        window.hideAlert(alertEl);
        try {
            if (button.dataset.action === "edit") {
                openModal(rule);
            } else if (button.dataset.action === "toggle") {
                await request(`/api/gem-ai-analysis/exclusions/${rule.id}`, "PUT", { ...rule, active: !rule.active });
                await load();
            } else if (button.dataset.action === "delete") {
                const confirmed = await window.showConfirm({
                    title: "Delete rule?",
                    description: `“${rule.name}” will no longer be applied to the text sent to the AI.`,
                    choices: [
                        { label: "Cancel", variant: "secondary", value: false },
                        { label: "Delete", variant: "danger", value: true },
                    ],
                });
                if (!confirmed) return;
                await request(`/api/gem-ai-analysis/exclusions/${rule.id}`, "DELETE");
                await load();
            }
        } catch (error) {
            window.showAlert(alertEl, error.message);
        }
    });

    // Same engine as the server: rules run in order, each match removed, blank lines tidied.
    testButton.addEventListener("click", () => {
        const original = sampleInput.value;
        let text = original;
        const parts = [];
        for (const rule of exclusions.filter((item) => item.active)) {
            let removed = 0;
            try {
                const flags = rule.flags.includes("g") ? rule.flags : `${rule.flags}g`;
                const before = text.length;
                text = text.replace(new RegExp(rule.pattern, flags), "");
                removed = before - text.length;
            } catch {
                parts.push(`${rule.name}: invalid`);
                continue;
            }
            if (removed) parts.push(`${rule.name}: −${removed}`);
        }
        text = text
            .split("\n")
            .map((line) => line.trimEnd())
            .filter((line, index, lines) => line || (index > 0 && lines[index - 1]))
            .join("\n")
            .trim();
        testOutput.textContent = text;
        testOutput.classList.toggle("d-none", !original);
        testSummary.textContent = original
            ? `${original.length} → ${text.length} characters (${Math.round((100 * (original.length - text.length)) / original.length)}% removed)` +
              (parts.length ? ` · ${parts.join(" · ")}` : "")
            : "";
    });

    load();
})();
