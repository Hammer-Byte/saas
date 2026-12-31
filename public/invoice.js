(() => {
    const invoiceForm = document.getElementById("invoice-detail-form");
    const invoiceAlert = document.getElementById("invoice-alert");
    const editInvoiceButton = document.getElementById("edit-invoice-btn");
    const saveInvoiceButton = document.getElementById("save-invoice-btn");
    const cancelEditInvoiceButton = document.getElementById("cancel-edit-invoice-btn");
    const deleteInvoiceButton = document.getElementById("delete-invoice-btn");
    const sendInvoiceReminderButton = document.getElementById("send-invoice-reminder-btn");
    const itemForm = document.getElementById("invoice-item-form");
    const itemFormAlert = document.getElementById("invoice-item-form-alert");
    const itemModalLabel = document.getElementById("invoice-item-modal-label");
    const itemIdField = document.getElementById("invoice-item-id");
    const itemNameField = document.getElementById("invoice-item-name");
    const itemCostField = document.getElementById("invoice-item-cost");
    const itemQuantityField = document.getElementById("invoice-item-quantity");
    const openAddItemButton = document.getElementById("open-add-invoice-item-btn");
    const paymentForm = document.getElementById("invoice-payment-form");
    const paymentFormAlert = document.getElementById("invoice-payment-form-alert");
    const paymentModalLabel = document.getElementById("invoice-payment-modal-label");
    const paymentIdField = document.getElementById("invoice-payment-id");
    const paymentPaidField = document.getElementById("invoice-payment-paid");
    const paymentAmountField = document.getElementById("invoice-payment-amount");
    const paymentGstField = document.getElementById("invoice-payment-gst");
    const paymentNoteField = document.getElementById("invoice-payment-note");
    const paymentDateField = document.getElementById("invoice-payment-date");
    const openAddPaymentButton = document.getElementById("open-add-invoice-payment-btn");
    let dueDateSnapshot = "";

    const dueDateField = invoiceForm?.elements.namedItem("due_date");
    if (dueDateField?.dataset.date) {
        dueDateField.value = getReadableDate("DD/MM/YYYY", dueDateField.dataset.date);
    }

    const createdOnField = document.getElementById("invoice-created-on");
    if (createdOnField?.dataset.date) {
        createdOnField.value =
            getReadableDate("DD/MM/YYYY", createdOnField.dataset.date) || "-";
    }

    function setDueDateEditing(enabled) {
        const dueDateField = invoiceForm?.elements.namedItem("due_date");
        if (dueDateField) dueDateField.disabled = !enabled;
        editInvoiceButton?.classList.toggle("d-none", enabled);
        saveInvoiceButton?.classList.toggle("d-none", !enabled);
        cancelEditInvoiceButton?.classList.toggle("d-none", !enabled);
        if (enabled) dueDateField?.focus();
    }

    editInvoiceButton?.addEventListener("click", () => {
        hideAlert(invoiceAlert);
        dueDateSnapshot = invoiceForm?.elements.namedItem("due_date")?.value || "";
        setDueDateEditing(true);
    });

    cancelEditInvoiceButton?.addEventListener("click", () => {
        hideAlert(invoiceAlert);
        const dueDateField = invoiceForm?.elements.namedItem("due_date");
        if (dueDateField) dueDateField.value = dueDateSnapshot;
        setDueDateEditing(false);
    });

    invoiceForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(invoiceAlert);

        const invoiceId = Number(invoiceForm.dataset.invoiceId);
        const due_date = getWritableDate(
            "YYYY-MM-DD",
            invoiceForm.elements.namedItem("due_date")?.value,
        );
        if (!due_date) {
            showAlert(invoiceAlert, "Due date is required.", "danger");
            return;
        }

        if (saveInvoiceButton) saveInvoiceButton.disabled = true;

        try {
            const response = await fetch("/api/customer-invoices", {
                method: "PATCH",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: invoiceId, due_date }),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(invoiceAlert, data.error || "Failed to update invoice.", "danger");
                return;
            }

            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(invoiceAlert, "Failed to update invoice.", "danger");
        } finally {
            if (saveInvoiceButton) saveInvoiceButton.disabled = false;
        }
    });

    deleteInvoiceButton?.addEventListener("click", async () => {
        const confirmed = await showConfirm({
            title: "Delete invoice?",
            description: "This cannot be undone.",
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) {
            return;
        }

        const invoiceId = invoiceForm?.dataset.invoiceId;
        try {
            const response = await fetch(`/api/customer-invoices/${invoiceId}`, {
                method: "DELETE",
                credentials: "same-origin",
            });

            if (!response.ok && response.status !== 204) {
                const data = await response.json().catch(() => ({}));
                showAlert(invoiceAlert, data.error || "Failed to delete invoice.", "danger");
                return;
            }

            window.location.href = "/app/invoices";
        } catch (error) {
            console.error(error);
            showAlert(invoiceAlert, "Failed to delete invoice.", "danger");
        }
    });

    const reminderForm = document.getElementById("invoice-reminder-form");
    const reminderFormAlert = document.getElementById("invoice-reminder-form-alert");
    const reminderSubmitButton = document.getElementById("invoice-reminder-submit");
    const reminderModalElement = document.getElementById("invoice-reminder-modal");
    const reminderSubjectField = document.getElementById("invoice-reminder-subject");
    const reminderBodyField = document.getElementById("invoice-reminder-body");
    const reminderPreviewFrame = document.getElementById("invoice-reminder-preview");

    function refreshReminderPreview() {
        if (!reminderPreviewFrame) return;
        reminderPreviewFrame.srcdoc = reminderBodyField?.value || "";
    }

    reminderBodyField?.addEventListener("input", refreshReminderPreview);
    reminderModalElement?.addEventListener("shown.bs.modal", refreshReminderPreview);
    refreshReminderPreview();

    reminderForm?.addEventListener("submit", async (event) => {
        event.preventDefault();

        const invoiceId = invoiceForm?.dataset.invoiceId;
        if (!invoiceId || sendInvoiceReminderButton?.disabled) return;

        const emails = Array.from(
            reminderForm.querySelectorAll('input[name="emails"]:checked'),
        ).map((input) => input.value);
        const subject = String(reminderSubjectField?.value || "").trim();
        const body = String(reminderBodyField?.value || "").trim();

        hideAlert(reminderFormAlert);
        hideAlert(invoiceAlert);

        if (!emails.length) {
            showAlert(reminderFormAlert, "Select at least one email.", "danger");
            return;
        }
        if (!subject || !body) {
            showAlert(reminderFormAlert, "Subject and body are required.", "danger");
            return;
        }

        if (reminderSubmitButton) reminderSubmitButton.disabled = true;

        try {
            const response = await fetch(`/api/customer-invoices/${invoiceId}/reminder`, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ emails, subject, body }),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(
                    reminderFormAlert,
                    data.error || "Failed to send reminder.",
                    "danger",
                );
                return;
            }

            if (reminderModalElement) {
                window.bootstrap.Modal.getOrCreateInstance(reminderModalElement).hide();
            }
            showAlert(invoiceAlert, data.message || "Reminder sent.", "success");
        } catch (error) {
            console.error(error);
            showAlert(reminderFormAlert, "Failed to send reminder.", "danger");
        } finally {
            if (reminderSubmitButton) reminderSubmitButton.disabled = false;
        }
    });

    const usageForm = document.getElementById("service-usage-form");
    const usageAlert = document.getElementById("service-usage-alert");
    const usageStartField = document.getElementById("service-usage-start");
    const usageEndField = document.getElementById("service-usage-end");
    const usagePreview = document.getElementById("service-usage-preview");
    const usageRows = document.getElementById("service-usage-rows");
    const usageStatus = document.getElementById("service-usage-status");
    const usageSubmitButton = document.getElementById("service-usage-submit");
    let usageRequestNumber = 0;

    function resetUsagePreview(message) {
        hideAlert(usageAlert);
        usagePreview?.classList.add("d-none");
        usageRows?.replaceChildren();
        if (usageSubmitButton) usageSubmitButton.disabled = true;
        if (usageStatus) usageStatus.textContent = message;
    }

    async function loadUsagePreview() {
        const requestNumber = ++usageRequestNumber;
        const start_date = usageStartField.value;
        const end_date = usageEndField.value;
        if (!start_date || !end_date) {
            resetUsagePreview("Pick a date range to see the cost.");
            return;
        }
        resetUsagePreview("Fetching usage…");

        try {
            const search = new URLSearchParams({ start_date, end_date });
            const response = await fetch(
                `/api/customer-invoices/${usageForm.dataset.invoiceId}/service-usage?${search}`,
                { credentials: "same-origin" },
            );
            const data = await response.json().catch(() => ({}));
            if (requestNumber !== usageRequestNumber) return;

            if (!response.ok) {
                resetUsagePreview("");
                showAlert(usageAlert, data.error || "Failed to fetch service usage.", "danger");
                return;
            }

            if (!data.serviceUsages.length) {
                resetUsagePreview("No service usage found in this date range.");
                return;
            }

            data.serviceUsages.forEach((usage) => {
                const row = usageRows.insertRow();
                [
                    usage.application_title,
                    usage.service_title,
                    usage.quantity,
                    usage.cost.toFixed(4),
                    usage.amount.toFixed(2),
                ].forEach((value) => {
                    row.insertCell().textContent = value;
                });
            });
            const total = data.serviceUsages.reduce((sum, usage) => sum + usage.amount, 0);
            usageStatus.textContent = `Total before GST: ${total.toFixed(2)}`;
            usagePreview.classList.remove("d-none");
            usageSubmitButton.disabled = false;
        } catch (error) {
            console.error(error);
            if (requestNumber !== usageRequestNumber) return;
            resetUsagePreview("");
            showAlert(usageAlert, "Failed to fetch service usage.", "danger");
        }
    }

    usageStartField?.addEventListener("change", loadUsagePreview);
    usageEndField?.addEventListener("change", loadUsagePreview);

    document.getElementById("service-usage-modal")?.addEventListener("show.bs.modal", () => {
        usageRequestNumber += 1;
        usageForm.reset();
        resetUsagePreview("Pick a date range to see the cost.");
    });

    usageForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(usageAlert);
        usageSubmitButton.disabled = true;

        try {
            const response = await fetch(
                `/api/customer-invoices/${usageForm.dataset.invoiceId}/service-usage`,
                {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        start_date: usageStartField.value,
                        end_date: usageEndField.value,
                    }),
                },
            );
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(usageAlert, data.error || "Failed to add service usage.", "danger");
                usageSubmitButton.disabled = false;
                return;
            }

            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(usageAlert, "Failed to add service usage.", "danger");
            usageSubmitButton.disabled = false;
        }
    });

    openAddItemButton?.addEventListener("click", () => {
        hideAlert(itemFormAlert);
        if (itemModalLabel) itemModalLabel.textContent = "Add item";
        if (itemIdField) itemIdField.value = "";
        if (itemNameField) itemNameField.value = "";
        if (itemCostField) itemCostField.value = "0";
        if (itemQuantityField) itemQuantityField.value = "1";
    });

    document.querySelectorAll(".invoice-item-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            hideAlert(itemFormAlert);
            if (itemModalLabel) itemModalLabel.textContent = "Edit item";
            if (itemIdField) itemIdField.value = button.dataset.id || "";
            if (itemNameField) itemNameField.value = button.dataset.item || "";
            if (itemCostField) itemCostField.value = button.dataset.cost || "0";
            if (itemQuantityField) itemQuantityField.value = button.dataset.quantity || "1";

            const modalElement = document.getElementById("invoice-item-modal");
            if (modalElement && window.bootstrap?.Modal) {
                window.bootstrap.Modal.getOrCreateInstance(modalElement).show();
            }
        });
    });

    document.querySelectorAll(".invoice-item-delete-btn").forEach((button) => {
        button.addEventListener("click", async () => {
            const confirmed = await showConfirm({
                title: "Delete item?",
                description: "This cannot be undone.",
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) {
                return;
            }

            const invoiceId = itemForm?.dataset.invoiceId;
            try {
                const response = await fetch(`/api/invoice-items/${button.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    showAlert(invoiceAlert, data.error || "Failed to delete item.", "danger");
                    return;
                }

                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(invoiceAlert, "Failed to delete item.", "danger");
            }
        });
    });

    itemForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(itemFormAlert);

        const invoiceId = Number(itemForm.dataset.invoiceId);
        const itemId = itemIdField?.value || "";
        const payload = {
            item: itemNameField?.value?.trim() || "",
            cost: Number(itemCostField?.value || 0),
            quantity: Number(itemQuantityField?.value || 0),
        };

        if (!payload.item) {
            showAlert(itemFormAlert, "Item is required.", "danger");
            return;
        }

        if (payload.quantity <= 0) {
            showAlert(itemFormAlert, "Quantity must be greater than 0.", "danger");
            return;
        }

        const submitButton = itemForm.querySelector('button[type="submit"]');
        if (submitButton) submitButton.disabled = true;

        try {
            const response = await fetch(
                itemId ? `/api/invoice-items/${itemId}` : "/api/invoice-items",
                {
                    method: itemId ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(
                        itemId
                            ? payload
                            : { customer_invoice_id: invoiceId, ...payload },
                    ),
                },
            );
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(itemFormAlert, data.error || "Failed to save item.", "danger");
                return;
            }

            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(itemFormAlert, "Failed to save item.", "danger");
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });

    function roundMoney(value) {
        return Math.round(Number(value || 0) * 100) / 100;
    }

    function splitPaid(paid) {
        const amount = roundMoney(paid / 1.18);
        const gst = roundMoney(amount * 0.18);
        return { amount, gst };
    }

    function updatePaymentSplit() {
        const { amount, gst } = splitPaid(paymentPaidField?.value);
        if (paymentAmountField) paymentAmountField.value = amount.toFixed(2);
        if (paymentGstField) paymentGstField.value = gst.toFixed(2);
    }

    paymentPaidField?.addEventListener("input", updatePaymentSplit);

    openAddPaymentButton?.addEventListener("click", () => {
        hideAlert(paymentFormAlert);
        if (paymentModalLabel) paymentModalLabel.textContent = "Add payment";
        if (paymentIdField) paymentIdField.value = "";
        if (paymentPaidField) paymentPaidField.value = "0";
        if (paymentNoteField) paymentNoteField.value = "";
        if (paymentDateField) {
            paymentDateField.value = getReadableDate(
                "DD/MM/YYYY",
                window.getIstDateTime?.() || new Date(),
            );
        }
        updatePaymentSplit();
    });

    document.querySelectorAll(".invoice-payment-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            hideAlert(paymentFormAlert);
            if (paymentModalLabel) paymentModalLabel.textContent = "Edit payment";
            if (paymentIdField) paymentIdField.value = button.dataset.id || "";
            if (paymentPaidField) {
                paymentPaidField.value = roundMoney(
                    Number(button.dataset.amount || 0) + Number(button.dataset.gst || 0),
                );
            }
            if (paymentNoteField) paymentNoteField.value = button.dataset.note || "";
            if (paymentDateField) {
                paymentDateField.value =
                    getReadableDate("DD/MM/YYYY", button.dataset.createdOn) ||
                    getReadableDate(
                        "DD/MM/YYYY",
                        window.getIstDateTime?.() || new Date(),
                    );
            }
            updatePaymentSplit();

            const modalElement = document.getElementById("invoice-payment-modal");
            if (modalElement && window.bootstrap?.Modal) {
                window.bootstrap.Modal.getOrCreateInstance(modalElement).show();
            }
        });
    });

    document.querySelectorAll(".invoice-payment-delete-btn").forEach((button) => {
        button.addEventListener("click", async () => {
            const confirmed = await showConfirm({
                title: "Delete payment?",
                description: "This cannot be undone.",
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) {
                return;
            }

            try {
                const response = await fetch(`/api/invoice-payments/${button.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });

                if (!response.ok && response.status !== 204) {
                    const data = await response.json().catch(() => ({}));
                    showAlert(invoiceAlert, data.error || "Failed to delete payment.", "danger");
                    return;
                }

                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(invoiceAlert, "Failed to delete payment.", "danger");
            }
        });
    });

    paymentForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(paymentFormAlert);

        const invoiceId = Number(paymentForm.dataset.invoiceId);
        const paymentId = paymentIdField?.value || "";
        const paid = Number(paymentPaidField?.value || 0);
        const { amount } = splitPaid(paid);
        const note = paymentNoteField?.value?.trim() || "";
        const created_on = getWritableDate("YYYY-MM-DD", paymentDateField?.value || "");

        if (paid < 0) {
            showAlert(paymentFormAlert, "Paid must be 0 or more.", "danger");
            return;
        }

        if (!created_on) {
            showAlert(paymentFormAlert, "Payment date is required (dd/mm/yyyy).", "danger");
            return;
        }

        const payload = { amount, created_on };
        if (note) payload.note = note;

        const submitButton = paymentForm.querySelector('button[type="submit"]');
        if (submitButton) submitButton.disabled = true;

        try {
            const response = await fetch(
                paymentId ? `/api/invoice-payments/${paymentId}` : "/api/invoice-payments",
                {
                    method: paymentId ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(
                        paymentId ? payload : { customer_invoice_id: invoiceId, ...payload },
                    ),
                },
            );
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(paymentFormAlert, data.error || "Failed to save payment.", "danger");
                return;
            }

            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(paymentFormAlert, "Failed to save payment.", "danger");
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });
})();
