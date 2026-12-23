(() => {
    const form = document.getElementById("expense-form");
    const formAlert = document.getElementById("expense-form-alert");
    const pageAlert = document.getElementById("expenses-alert");
    const modalElement = document.getElementById("expense-modal");
    const modalLabel = document.getElementById("expense-modal-label");
    const openAddButton = document.getElementById("open-add-expense-btn");
    const searchInput = document.getElementById("expenses-search");
    const tableBody = document.getElementById("expenses-tbody");
    const emptyState = document.getElementById("expenses-empty");
    const tableWrap = document.getElementById("expenses-table-wrap");
    const nonLoanedTotalElement = document.getElementById("expenses-non-loaned-total");
    const loanedTotalElement = document.getElementById("expenses-loaned-total");
    const countElement = document.getElementById("expenses-count");
    const nonGstInput = document.getElementById("expense-non-gst-purchase");
    const invoiceInput = document.getElementById("expense-invoice");
    const invoiceOptionalLabel = document.getElementById("expense-invoice-optional-label");
    const invoiceHelp = document.getElementById("expense-invoice-help");
    const currentInvoiceElement = document.getElementById("expense-current-invoice");

    if (!form || !tableBody) {
        return;
    }

    const idInput = form.elements.namedItem("id");
    const titleInput = form.elements.namedItem("title");
    const descriptionInput = form.elements.namedItem("description");
    const amountInput = form.elements.namedItem("amount");
    const dateInput = form.elements.namedItem("expense_date");
    const loanedInput = form.elements.namedItem("loaned");
    const projectInput = form.elements.namedItem("project_id");

    function syncInvoiceRequirement() {
        const nonGst = Boolean(nonGstInput?.checked);
        const hasExistingMedia = Boolean(idInput.value && form.dataset.existingMediaId);
        if (invoiceOptionalLabel) {
            invoiceOptionalLabel.hidden = !nonGst;
        }
        if (invoiceHelp) {
            invoiceHelp.textContent = nonGst
                ? "Optional for Non GST purchases."
                : hasExistingMedia
                  ? "Upload a new file to replace the current invoice."
                  : "Required for GST purchases.";
        }
        if (invoiceInput) {
            invoiceInput.required = !nonGst && !hasExistingMedia;
        }
    }

    function showCurrentInvoice(mediaId, mediaName) {
        if (!currentInvoiceElement) return;
        if (!mediaId) {
            currentInvoiceElement.classList.add("d-none");
            currentInvoiceElement.innerHTML = "";
            form.dataset.existingMediaId = "";
            return;
        }
        form.dataset.existingMediaId = String(mediaId);
        currentInvoiceElement.classList.remove("d-none");
        currentInvoiceElement.innerHTML = `Current file: <a href="/api/media/${mediaId}" target="_blank" rel="noopener noreferrer">${
            mediaName || "Invoice"
        }</a>`;
    }

    function resetForm() {
        form.reset();
        idInput.value = "";
        form.dataset.existingMediaId = "";
        showCurrentInvoice("", "");
        hideAlert(formAlert);
        syncInvoiceRequirement();
    }

    function openAddModal() {
        resetForm();
        modalLabel.textContent = "Add expense";
        dateInput.value = getReadableDate(
            "DD/MM/YYYY",
            window.getIstDateTime?.() || new Date(),
        );
        syncInvoiceRequirement();
    }

    function openEditModal(row) {
        hideAlert(formAlert);
        modalLabel.textContent = "Edit expense";
        idInput.value = row.dataset.id || "";
        titleInput.value = row.dataset.title || "";
        descriptionInput.value = row.dataset.description || "";
        amountInput.value = row.dataset.amount || "";
        dateInput.value = getReadableDate("DD/MM/YYYY", row.dataset.expenseDate);
        loanedInput.checked = row.dataset.loaned === "true";
        projectInput.value = row.dataset.projectId || "";
        if (nonGstInput) nonGstInput.checked = row.dataset.nonGstPurchase === "true";
        if (invoiceInput) invoiceInput.value = "";
        showCurrentInvoice(row.dataset.mediaId || "", row.dataset.mediaName || "");
        syncInvoiceRequirement();
    }

    function updateSummary() {
        const visibleRows = [...tableBody.querySelectorAll("tr")].filter(
            (row) => !row.classList.contains("d-none"),
        );
        let nonLoanedTotal = 0;
        let loanedTotal = 0;

        for (const row of visibleRows) {
            const amount = Number(row.dataset.amount || 0);
            if (row.dataset.loaned === "true") {
                loanedTotal += amount;
            } else {
                nonLoanedTotal += amount;
            }
        }

        if (nonLoanedTotalElement) {
            nonLoanedTotalElement.textContent = Number(nonLoanedTotal || 0).toFixed(2);
        }
        if (loanedTotalElement) {
            loanedTotalElement.textContent = Number(loanedTotal || 0).toFixed(2);
        }
        if (countElement) countElement.textContent = visibleRows.length;

        const hasVisible = visibleRows.length > 0;
        emptyState?.classList.toggle("d-none", hasVisible);
        tableWrap?.classList.toggle("d-none", !hasVisible);
    }

    function applySearch() {
        const query = (searchInput?.value || "").trim().toLowerCase();

        [...tableBody.querySelectorAll("tr")].forEach((row) => {
            const haystack = [
                row.dataset.title || "",
                row.dataset.description || "",
                row.dataset.amount || "",
                row.dataset.expenseDate || "",
                row.dataset.loaned === "true" ? "loaned" : "",
                row.dataset.nonGstPurchase === "true" ? "non gst" : "",
                row.dataset.mediaName || "",
                row.dataset.projectTitle || "",
            ]
                .join(" ")
                .toLowerCase();

            row.classList.toggle("d-none", query && !haystack.includes(query));
        });

        updateSummary();
    }

    openAddButton?.addEventListener("click", openAddModal);
    nonGstInput?.addEventListener("change", syncInvoiceRequirement);
    searchInput?.addEventListener("input", applySearch);

    tableBody.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".expense-edit-btn")) {
            openEditModal(row);
            const modal = window.bootstrap?.Modal?.getOrCreateInstance(modalElement);
            modal?.show();
            return;
        }

        if (event.target.closest(".expense-delete-btn")) {
            const confirmed = await showConfirm({
                title: "Delete expense?",
                description: "This cannot be undone.",
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) {
                return;
            }

            hideAlert(pageAlert);
            try {
                const response = await fetch(`/api/expenses/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });

                if (!response.ok && response.status !== 204) {
                    const data = await response.json().catch(() => ({}));
                    showAlert(pageAlert, data.error || "Failed to delete expense.", "danger");
                    return;
                }

                row.remove();
                applySearch();
                showAlert(pageAlert, "Expense deleted.", "success");
            } catch (error) {
                console.error(error);
                showAlert(pageAlert, "Failed to delete expense.", "danger");
            }
        }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(formAlert);

        const id = idInput.value ? Number(idInput.value) : null;
        const title = titleInput.value.trim();
        const expenseDate = getWritableDate("YYYY-MM-DD", dateInput.value);
        const amount = Number(amountInput.value);
        const nonGst = Boolean(nonGstInput?.checked);
        const file = invoiceInput?.files?.[0] || null;
        const existingMediaId = form.dataset.existingMediaId || "";

        if (!title || !expenseDate || Number.isNaN(amount)) {
            showAlert(formAlert, "Please fill in title, amount, and date.", "danger");
            return;
        }

        if (!nonGst && !file && !existingMediaId) {
            showAlert(
                formAlert,
                "Purchase invoice is required unless this is a Non GST purchase.",
                "danger",
            );
            return;
        }

        if (file) {
            const sizeCheck = window.validateUploadFiles?.(file);
            if (sizeCheck && !sizeCheck.ok) {
                showAlert(formAlert, sizeCheck.error || "File is too large.", "danger");
                return;
            }
        }

        const formData = new FormData();
        if (id) formData.append("id", String(id));
        formData.append("title", title);
        formData.append("description", descriptionInput.value.trim());
        formData.append("amount", String(amount));
        formData.append("expense_date", expenseDate);
        formData.append("loaned", loanedInput.checked ? "1" : "0");
        formData.append("non_gst_purchase", nonGst ? "1" : "0");
        formData.append("project_id", projectInput.value);
        if (file) formData.append("file", file);

        const submitButton = document.getElementById("expense-submit-btn");
        if (submitButton) submitButton.disabled = true;

        try {
            const response = await fetch("/api/expenses", {
                method: id ? "PATCH" : "POST",
                credentials: "same-origin",
                body: formData,
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(formAlert, data.error || "Failed to save expense.", "danger");
                return;
            }

            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(formAlert, "Failed to save expense.", "danger");
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });

    const expensesTable = document.getElementById("expenses-table");
    if (expensesTable?.tBodies?.[0]) {
        bindSortableHeaders({
            table: expensesTable,
            getValue(row, sortKey) {
                if (sortKey === "amount") {
                    return Number(row.dataset.amount || 0);
                }
                if (sortKey === "expenseDate") {
                    return row.dataset.expenseDate || "";
                }
                return row.dataset[sortKey] ?? row.textContent;
            },
        });
    }

    syncInvoiceRequirement();
})();
