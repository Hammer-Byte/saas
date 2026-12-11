(() => {
    const pageAlert = document.getElementById("gem-vendors-alert") || document.getElementById("gem-ai-rules-alert") || document.getElementById("gem-scanner-alert");

    // --- Vendor name CRUD ---
    const vendorForm = document.getElementById("vendor-form");
    const vendorFormAlert = document.getElementById("vendor-form-alert");
    const vendorModalElement = document.getElementById("vendor-modal");
    const vendorModalLabel = document.getElementById("vendor-modal-label");
    const vendorSubmitButton = document.getElementById("vendor-submit-btn");
    const openAddVendorButton = document.getElementById("open-add-vendor-btn");
    const vendorsTbody = document.getElementById("vendors-tbody");
    const vendorIdInput = vendorForm?.elements.namedItem("id");
    const vendorNameInput = vendorForm?.elements.namedItem("name");

    function openAddVendorModal() {
        vendorForm?.reset();
        if (vendorIdInput) vendorIdInput.value = "";
        hideAlert(vendorFormAlert);
        if (vendorModalLabel) vendorModalLabel.textContent = "Add vendor";
    }

    function openEditVendorModal(row) {
        hideAlert(vendorFormAlert);
        if (vendorModalLabel) vendorModalLabel.textContent = "Edit vendor";
        if (vendorIdInput) vendorIdInput.value = row.dataset.id || "";
        if (vendorNameInput) vendorNameInput.value = row.dataset.name || "";
    }

    openAddVendorButton?.addEventListener("click", openAddVendorModal);

    vendorsTbody?.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".vendor-edit-btn")) {
            openEditVendorModal(row);
            window.bootstrap?.Modal?.getOrCreateInstance(vendorModalElement)?.show();
            return;
        }

        if (event.target.closest(".vendor-delete-btn")) {
            const confirmed = await window.showConfirm({
                title: "Delete vendor?",
                description: "This removes the vendor from the catalog and from any tenders.",
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) return;
            try {
                const response = await fetch(`/api/gem-vendors/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    showAlert(pageAlert, data.error || "Failed to delete vendor.", "danger");
                    return;
                }
                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(pageAlert, "Failed to delete vendor.", "danger");
            }
        }
    });

    vendorForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(vendorFormAlert);
        const vendorId = Number(vendorIdInput?.value || 0);
        const name = String(vendorNameInput?.value || "").trim();
        const isEdit = Number.isInteger(vendorId) && vendorId > 0;
        if (!name) {
            showAlert(vendorFormAlert, "Name is required.", "danger");
            return;
        }
        if (vendorSubmitButton) vendorSubmitButton.disabled = true;
        try {
            const response = await fetch(
                isEdit ? `/api/gem-vendors/${vendorId}` : "/api/gem-vendors",
                {
                    method: isEdit ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name }),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(vendorFormAlert, data.error || "Failed to save vendor.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(vendorFormAlert, "Failed to save vendor.", "danger");
        } finally {
            if (vendorSubmitButton) vendorSubmitButton.disabled = false;
        }
    });

    // --- Category → vendors ---
    const categoryTbody = document.getElementById("category-vendors-tbody");
    const categoryModalElement = document.getElementById("category-vendors-modal");
    const categoryModalLabel = document.getElementById("category-vendors-modal-label");
    const categoryForm = document.getElementById("category-vendors-form");
    const categoryFormAlert = document.getElementById("category-vendors-form-alert");
    const categoryIdInput = document.getElementById("category-assign-id");
    const categoryNameLabel = document.getElementById("category-assign-name");
    const categorySubmitButton = document.getElementById("category-vendors-submit-btn");
    const categoryVendorsFilter = document.getElementById("category-vendors-filter");

    function selectedVendorIds() {
        if (!categoryVendorsFilter) return [];
        return [...categoryVendorsFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => Number(input.value))
            .filter((id) => id >= 1);
    }

    function selectedVendorLabels() {
        if (!categoryVendorsFilter) return [];
        return [...categoryVendorsFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => input.dataset.label || input.value)
            .filter(Boolean);
    }

    function updateCategoryVendorsLabel() {
        if (!categoryVendorsFilter) return;
        const labelEl = categoryVendorsFilter.querySelector(".gem-multi-filter-label");
        if (!labelEl) return;
        const emptyLabel = categoryVendorsFilter.dataset.emptyLabel || "Select vendors…";
        const labels = selectedVendorLabels();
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

    function setSelectedVendorIds(ids) {
        const wanted = new Set((ids || []).map(String));
        if (!categoryVendorsFilter) return;
        for (const input of categoryVendorsFilter.querySelectorAll(".gem-multi-filter-option")) {
            input.checked = wanted.has(String(input.value));
        }
        updateCategoryVendorsLabel();
    }

    categoryVendorsFilter?.addEventListener("change", (event) => {
        if (event.target?.classList?.contains("gem-multi-filter-option")) {
            updateCategoryVendorsLabel();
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
            categoryModalLabel.textContent = `Assign vendors — ${row.dataset.categoryName || ""}`;
        }
        const ids = String(row.dataset.vendorIds || "")
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean);
        setSelectedVendorIds(ids);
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
            const response = await fetch(`/api/gem-vendors/by-category/${categoryId}`, {
                method: "PATCH",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ vendor_ids: selectedVendorIds() }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(
                    categoryFormAlert,
                    data.error || "Failed to update category vendors.",
                    "danger",
                );
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(categoryFormAlert, "Failed to update category vendors.", "danger");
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

    updateCategoryVendorsLabel();
})();
