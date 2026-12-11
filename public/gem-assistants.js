(() => {
    const pageAlert = document.getElementById("gem-assistants-alert");

    // --- Assistant name CRUD ---
    const assistantForm = document.getElementById("assistant-form");
    const assistantFormAlert = document.getElementById("assistant-form-alert");
    const assistantModalElement = document.getElementById("assistant-modal");
    const assistantModalLabel = document.getElementById("assistant-modal-label");
    const assistantSubmitButton = document.getElementById("assistant-submit-btn");
    const openAddAssistantButton = document.getElementById("open-add-assistant-btn");
    const assistantsTbody = document.getElementById("assistants-tbody");
    const assistantIdInput = assistantForm?.elements.namedItem("id");
    const assistantNameInput = assistantForm?.elements.namedItem("name");

    function openAddAssistantModal() {
        assistantForm?.reset();
        if (assistantIdInput) assistantIdInput.value = "";
        hideAlert(assistantFormAlert);
        if (assistantModalLabel) assistantModalLabel.textContent = "Add assistant";
    }

    function openEditAssistantModal(row) {
        hideAlert(assistantFormAlert);
        if (assistantModalLabel) assistantModalLabel.textContent = "Edit assistant";
        if (assistantIdInput) assistantIdInput.value = row.dataset.id || "";
        if (assistantNameInput) assistantNameInput.value = row.dataset.name || "";
    }

    openAddAssistantButton?.addEventListener("click", openAddAssistantModal);

    assistantsTbody?.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".assistant-edit-btn")) {
            openEditAssistantModal(row);
            window.bootstrap?.Modal?.getOrCreateInstance(assistantModalElement)?.show();
            return;
        }

        if (event.target.closest(".assistant-delete-btn")) {
            const confirmed = await window.showConfirm({
                title: "Delete assistant?",
                description: "This removes the assistant from the catalog and from any tenders.",
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) return;
            try {
                const response = await fetch(`/api/gem-assistants/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    showAlert(pageAlert, data.error || "Failed to delete assistant.", "danger");
                    return;
                }
                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(pageAlert, "Failed to delete assistant.", "danger");
            }
        }
    });

    assistantForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(assistantFormAlert);
        const assistantId = Number(assistantIdInput?.value || 0);
        const name = String(assistantNameInput?.value || "").trim();
        const isEdit = Number.isInteger(assistantId) && assistantId > 0;
        if (!name) {
            showAlert(assistantFormAlert, "Name is required.", "danger");
            return;
        }
        if (assistantSubmitButton) assistantSubmitButton.disabled = true;
        try {
            const response = await fetch(
                isEdit ? `/api/gem-assistants/${assistantId}` : "/api/gem-assistants",
                {
                    method: isEdit ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name }),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(assistantFormAlert, data.error || "Failed to save assistant.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(assistantFormAlert, "Failed to save assistant.", "danger");
        } finally {
            if (assistantSubmitButton) assistantSubmitButton.disabled = false;
        }
    });

    // --- Category → assistants ---
    const categoryTbody = document.getElementById("category-assistants-tbody");
    const categoryModalElement = document.getElementById("category-assistants-modal");
    const categoryModalLabel = document.getElementById("category-assistants-modal-label");
    const categoryForm = document.getElementById("category-assistants-form");
    const categoryFormAlert = document.getElementById("category-assistants-form-alert");
    const categoryIdInput = document.getElementById("category-assign-id");
    const categoryNameLabel = document.getElementById("category-assign-name");
    const categorySubmitButton = document.getElementById("category-assistants-submit-btn");
    const categoryAssistantsFilter = document.getElementById("category-assistants-filter");

    function selectedAssistantIds() {
        if (!categoryAssistantsFilter) return [];
        return [...categoryAssistantsFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => Number(input.value))
            .filter((id) => id >= 1);
    }

    function selectedAssistantLabels() {
        if (!categoryAssistantsFilter) return [];
        return [...categoryAssistantsFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => input.dataset.label || input.value)
            .filter(Boolean);
    }

    function updateCategoryAssistantsLabel() {
        if (!categoryAssistantsFilter) return;
        const labelEl = categoryAssistantsFilter.querySelector(".gem-multi-filter-label");
        if (!labelEl) return;
        const emptyLabel = categoryAssistantsFilter.dataset.emptyLabel || "Select assistants…";
        const labels = selectedAssistantLabels();
        if (!labels.length) {
            labelEl.textContent = emptyLabel;
            return;
        }
        if (labels.length <= 2) {
            labelEl.textContent = labels.join(", ");
            return;
        }
        labelEl.textContent = `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
    }

    function setSelectedAssistantIds(ids) {
        const wanted = new Set((ids || []).map(String));
        if (!categoryAssistantsFilter) return;
        for (const input of categoryAssistantsFilter.querySelectorAll(".gem-multi-filter-option")) {
            input.checked = wanted.has(String(input.value));
        }
        updateCategoryAssistantsLabel();
    }

    categoryAssistantsFilter?.addEventListener("change", (event) => {
        if (event.target?.classList?.contains("gem-multi-filter-option")) {
            updateCategoryAssistantsLabel();
        }
    });

    categoryTbody?.addEventListener("click", (event) => {
        const row = event.target.closest("tr[data-category-id]");
        if (!row || !event.target.closest(".category-assign-btn")) return;
        hideAlert(categoryFormAlert);
        if (categoryIdInput) categoryIdInput.value = row.dataset.categoryId || "";
        if (categoryNameLabel) {
            categoryNameLabel.textContent = `Category: ${row.dataset.categoryName || ""}`;
        }
        if (categoryModalLabel) {
            categoryModalLabel.textContent = `Assign assistants — ${row.dataset.categoryName || ""}`;
        }
        const ids = String(row.dataset.assistantIds || "")
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean);
        setSelectedAssistantIds(ids);
        window.bootstrap?.Modal?.getOrCreateInstance(categoryModalElement)?.show();
    });

    categoryForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(categoryFormAlert);
        const categoryId = Number(categoryIdInput?.value || 0);
        if (!(categoryId >= 1)) {
            showAlert(categoryFormAlert, "Invalid category.", "danger");
            return;
        }
        if (categorySubmitButton) categorySubmitButton.disabled = true;
        try {
            const response = await fetch(`/api/gem-assistants/by-category/${categoryId}`, {
                method: "PATCH",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ assistant_ids: selectedAssistantIds() }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(
                    categoryFormAlert,
                    data.error || "Failed to update category assistants.",
                    "danger",
                );
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(categoryFormAlert, "Failed to update category assistants.", "danger");
        } finally {
            if (categorySubmitButton) categorySubmitButton.disabled = false;
        }
    });

    // --- AI Rules ---
    const aiRuleForm = document.getElementById("ai-rule-form");
    const aiRuleFormAlert = document.getElementById("ai-rule-form-alert");
    const aiRuleModalElement = document.getElementById("ai-rule-modal");
    const aiRuleModalLabel = document.getElementById("ai-rule-modal-label");
    const aiRuleSubmitButton = document.getElementById("ai-rule-submit-btn");
    const openAddAiRuleButton = document.getElementById("open-add-ai-rule-btn");
    const aiRulesTbody = document.getElementById("ai-rules-tbody");
    const aiRuleIdInput = document.getElementById("ai-rule-id");
    const aiRuleTitleInput = document.getElementById("ai-rule-title");
    const aiRuleBodyInput = document.getElementById("ai-rule-body");

    function openAddAiRuleModal() {
        aiRuleForm?.reset();
        if (aiRuleIdInput) aiRuleIdInput.value = "";
        hideAlert(aiRuleFormAlert);
        if (aiRuleModalLabel) aiRuleModalLabel.textContent = "Add AI rule";
    }

    function openEditAiRuleModal(row) {
        hideAlert(aiRuleFormAlert);
        if (aiRuleModalLabel) aiRuleModalLabel.textContent = "Edit AI rule";
        if (aiRuleIdInput) aiRuleIdInput.value = row.dataset.id || "";
        if (aiRuleTitleInput) aiRuleTitleInput.value = row.dataset.title || "";
        if (aiRuleBodyInput) {
            try {
                aiRuleBodyInput.value = decodeURIComponent(row.dataset.body || "");
            } catch {
                aiRuleBodyInput.value = row.dataset.body || "";
            }
        }
    }

    openAddAiRuleButton?.addEventListener("click", openAddAiRuleModal);

    aiRulesTbody?.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".ai-rule-edit-btn")) {
            openEditAiRuleModal(row);
            window.bootstrap?.Modal?.getOrCreateInstance(aiRuleModalElement)?.show();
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
                const response = await fetch(`/api/gem-ai-rules/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    showAlert(pageAlert, data.error || "Failed to delete AI rule.", "danger");
                    return;
                }
                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(pageAlert, "Failed to delete AI rule.", "danger");
            }
        }
    });

    aiRuleForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(aiRuleFormAlert);
        const ruleId = Number(aiRuleIdInput?.value || 0);
        const title = String(aiRuleTitleInput?.value || "").trim();
        const body = String(aiRuleBodyInput?.value || "");
        const isEdit = Number.isInteger(ruleId) && ruleId > 0;
        if (!title) {
            showAlert(aiRuleFormAlert, "Title is required.", "danger");
            return;
        }
        if (aiRuleSubmitButton) aiRuleSubmitButton.disabled = true;
        try {
            const response = await fetch(
                isEdit ? `/api/gem-ai-rules/${ruleId}` : "/api/gem-ai-rules",
                {
                    method: isEdit ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title, body }),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(aiRuleFormAlert, data.error || "Failed to save AI rule.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(aiRuleFormAlert, "Failed to save AI rule.", "danger");
        } finally {
            if (aiRuleSubmitButton) aiRuleSubmitButton.disabled = false;
        }
    });

    updateCategoryAssistantsLabel();
})();
