(() => {
    const form = document.getElementById("assistant-form");
    const formAlert = document.getElementById("assistant-form-alert");
    const pageAlert = document.getElementById("gem-assistants-alert");
    const modalElement = document.getElementById("assistant-modal");
    const modalLabel = document.getElementById("assistant-modal-label");
    const submitButton = document.getElementById("assistant-submit-btn");
    const openAddButton = document.getElementById("open-add-assistant-btn");
    const tableBody = document.getElementById("assistants-tbody");
    const categoriesFilter = document.getElementById("assistant-categories-filter");

    const idInput = form?.elements.namedItem("id");
    const nameInput = form?.elements.namedItem("name");

    function selectedCategoryIds() {
        if (!categoriesFilter) return [];
        return [...categoriesFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => Number(input.value))
            .filter((id) => id >= 1);
    }

    function selectedCategoryLabels() {
        if (!categoriesFilter) return [];
        return [...categoriesFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => input.dataset.label || input.value)
            .filter(Boolean);
    }

    function updateCategoryLabel() {
        if (!categoriesFilter) return;
        const labelEl = categoriesFilter.querySelector(".gem-multi-filter-label");
        if (!labelEl) return;
        const emptyLabel = categoriesFilter.dataset.emptyLabel || "Select categories…";
        const labels = selectedCategoryLabels();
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

    function setSelectedCategoryIds(ids) {
        const wanted = new Set((ids || []).map(String));
        if (!categoriesFilter) return;
        for (const input of categoriesFilter.querySelectorAll(".gem-multi-filter-option")) {
            input.checked = wanted.has(String(input.value));
        }
        updateCategoryLabel();
    }

    function resetForm() {
        form?.reset();
        if (idInput) idInput.value = "";
        setSelectedCategoryIds([]);
        hideAlert(formAlert);
    }

    function openAddModal() {
        resetForm();
        if (modalLabel) modalLabel.textContent = "Add assistant";
        if (submitButton) submitButton.textContent = "Save";
    }

    function openEditModal(row) {
        hideAlert(formAlert);
        if (modalLabel) modalLabel.textContent = "Edit assistant";
        if (submitButton) submitButton.textContent = "Save";
        if (idInput) idInput.value = row.dataset.id || "";
        if (nameInput) nameInput.value = row.dataset.name || "";
        const categoryIds = String(row.dataset.categoryIds || "")
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean);
        setSelectedCategoryIds(categoryIds);
    }

    openAddButton?.addEventListener("click", openAddModal);

    categoriesFilter?.addEventListener("change", (event) => {
        if (event.target?.classList?.contains("gem-multi-filter-option")) {
            updateCategoryLabel();
        }
    });

    tableBody?.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".assistant-edit-btn")) {
            openEditModal(row);
            const modal = window.bootstrap?.Modal?.getOrCreateInstance(modalElement);
            modal?.show();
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

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(formAlert);

        const assistantId = Number(idInput?.value || 0);
        const name = String(nameInput?.value || "").trim();
        const tender_category_ids = selectedCategoryIds();
        const isEdit = Number.isInteger(assistantId) && assistantId > 0;

        if (!name) {
            showAlert(formAlert, "Name is required.", "danger");
            return;
        }
        if (!tender_category_ids.length) {
            showAlert(formAlert, "Select at least one category.", "danger");
            return;
        }

        if (submitButton) submitButton.disabled = true;
        try {
            const response = await fetch(
                isEdit ? `/api/gem-assistants/${assistantId}` : "/api/gem-assistants",
                {
                    method: isEdit ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name, tender_category_ids }),
                },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(formAlert, data.error || "Failed to save assistant.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(formAlert, "Failed to save assistant.", "danger");
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });

    updateCategoryLabel();
})();
