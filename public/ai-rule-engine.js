(() => {
    const page = window.__AI_RULE_ENGINE_PAGE__ || {};
    const activeTab = page.activeTab || null;
    const pageAlert = document.getElementById("ai-rule-engine-alert");

    const tabForm = document.getElementById("ai-rule-tab-form");
    const tabFormAlert = document.getElementById("ai-rule-tab-form-alert");
    const tabModalElement = document.getElementById("ai-rule-tab-modal");
    const tabModalLabel = document.getElementById("ai-rule-tab-modal-label");
    const tabSubmitButton = document.getElementById("ai-rule-tab-submit-btn");
    const openAddTabButton = document.getElementById("open-add-tab-btn");
    const editTabButton = document.getElementById("edit-tab-btn");
    const deleteTabButton = document.getElementById("delete-tab-btn");
    const tabIdInput = document.getElementById("ai-rule-tab-id");
    const tabNameInput = document.getElementById("ai-rule-tab-name");
    const tabSlugInput = document.getElementById("ai-rule-tab-slug");

    const ruleForm = document.getElementById("ai-rule-form");
    const ruleFormAlert = document.getElementById("ai-rule-form-alert");
    const ruleModalElement = document.getElementById("ai-rule-modal");
    const ruleModalLabel = document.getElementById("ai-rule-modal-label");
    const ruleSubmitButton = document.getElementById("ai-rule-submit-btn");
    const openAddRuleButton = document.getElementById("open-add-ai-rule-btn");
    const rulesTbody = document.getElementById("ai-rules-tbody");
    const ruleIdInput = document.getElementById("ai-rule-id");
    const ruleTitleInput = document.getElementById("ai-rule-title");
    const ruleBodyInput = document.getElementById("ai-rule-body");

    function openAddTabModal() {
        tabForm?.reset();
        if (tabIdInput) tabIdInput.value = "";
        hideAlert(tabFormAlert);
        if (tabModalLabel) tabModalLabel.textContent = "Add tab";
    }

    function openEditTabModal() {
        if (!activeTab) return;
        hideAlert(tabFormAlert);
        if (tabModalLabel) tabModalLabel.textContent = "Edit tab";
        if (tabIdInput) tabIdInput.value = String(activeTab.id || "");
        if (tabNameInput) tabNameInput.value = activeTab.name || "";
        if (tabSlugInput) tabSlugInput.value = activeTab.slug || "";
    }

    openAddTabButton?.addEventListener("click", openAddTabModal);
    editTabButton?.addEventListener("click", openEditTabModal);

    deleteTabButton?.addEventListener("click", async () => {
        if (!activeTab?.id) return;
        const confirmed = await window.showConfirm({
            title: "Delete tab?",
            description: "This tab must be empty. Rules must be moved or deleted first.",
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) return;
        try {
            const response = await fetch(`/api/ai-rule-engine/tabs/${activeTab.id}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to delete tab.", "danger");
                return;
            }
            window.location.href = "/app/ai-rule-engine";
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to delete tab.", "danger");
        }
    });

    tabForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(tabFormAlert);
        const tabId = Number(tabIdInput?.value || 0);
        const name = String(tabNameInput?.value || "").trim();
        const slug = String(tabSlugInput?.value || "").trim();
        const isEdit = Number.isInteger(tabId) && tabId > 0;
        if (!name) {
            showAlert(tabFormAlert, "Name is required.", "danger");
            return;
        }
        if (tabSubmitButton) tabSubmitButton.disabled = true;
        try {
            const response = await fetch(
                isEdit ? `/api/ai-rule-engine/tabs/${tabId}` : "/api/ai-rule-engine/tabs",
                {
                    method: isEdit ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name, slug: slug || undefined }),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(tabFormAlert, data.error || "Failed to save tab.", "danger");
                return;
            }
            const id = data.tab?.id || tabId;
            window.location.href = `/app/ai-rule-engine?tab=${id}`;
        } catch (error) {
            console.error(error);
            showAlert(tabFormAlert, "Failed to save tab.", "danger");
        } finally {
            if (tabSubmitButton) tabSubmitButton.disabled = false;
        }
    });

    function openAddRuleModal() {
        ruleForm?.reset();
        if (ruleIdInput) ruleIdInput.value = "";
        hideAlert(ruleFormAlert);
        if (ruleModalLabel) ruleModalLabel.textContent = "Add AI rule";
    }

    function openEditRuleModal(row) {
        hideAlert(ruleFormAlert);
        if (ruleModalLabel) ruleModalLabel.textContent = "Edit AI rule";
        if (ruleIdInput) ruleIdInput.value = row.dataset.id || "";
        if (ruleTitleInput) ruleTitleInput.value = row.dataset.title || "";
        if (ruleBodyInput) {
            try {
                ruleBodyInput.value = decodeURIComponent(row.dataset.body || "");
            } catch {
                ruleBodyInput.value = row.dataset.body || "";
            }
        }
    }

    openAddRuleButton?.addEventListener("click", openAddRuleModal);

    rulesTbody?.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".ai-rule-edit-btn")) {
            openEditRuleModal(row);
            window.bootstrap?.Modal?.getOrCreateInstance(ruleModalElement)?.show();
            return;
        }

        if (event.target.closest(".ai-rule-delete-btn")) {
            const confirmed = await window.showConfirm({
                title: "Delete AI rule?",
                description: "This permanently deletes the rule. Public URL will stop working.",
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) return;
            try {
                const response = await fetch(`/api/ai-rule-engine/rules/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    showAlert(pageAlert, data.error || "Failed to delete rule.", "danger");
                    return;
                }
                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(pageAlert, "Failed to delete rule.", "danger");
            }
        }
    });

    ruleForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(ruleFormAlert);
        if (!(Number(activeTab?.id) >= 1)) {
            showAlert(ruleFormAlert, "Select a tab first.", "danger");
            return;
        }
        const ruleId = Number(ruleIdInput?.value || 0);
        const title = String(ruleTitleInput?.value || "").trim();
        const body = String(ruleBodyInput?.value || "");
        const isEdit = Number.isInteger(ruleId) && ruleId > 0;
        if (!title) {
            showAlert(ruleFormAlert, "Title is required.", "danger");
            return;
        }
        if (ruleSubmitButton) ruleSubmitButton.disabled = true;
        try {
            const response = await fetch(
                isEdit ? `/api/ai-rule-engine/rules/${ruleId}` : "/api/ai-rule-engine/rules",
                {
                    method: isEdit ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        tab_id: Number(activeTab.id),
                        title,
                        body,
                    }),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(ruleFormAlert, data.error || "Failed to save rule.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(ruleFormAlert, "Failed to save rule.", "danger");
        } finally {
            if (ruleSubmitButton) ruleSubmitButton.disabled = false;
        }
    });
})();
