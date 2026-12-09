document.addEventListener("DOMContentLoaded", () => {
    const pageAlert = document.getElementById("suppliers-alert");
    const searchInput = document.getElementById("suppliers-search");
    const filterStatus = document.getElementById("suppliers-filter-status");
    const filterEmpty = document.getElementById("suppliers-filter-empty");
    const selectAllInput = document.getElementById("suppliers-select-all");
    const emailButton = document.getElementById("suppliers-email-btn");
    const tbody = document.getElementById("suppliers-tbody");
    const modalElement = document.getElementById("supplier-modal");
    const form = document.getElementById("supplier-form");
    const formAlert = document.getElementById("supplier-form-alert");
    const modalLabel = document.getElementById("supplier-modal-label");
    const idInput = document.getElementById("supplier-id");
    const nameInput = document.getElementById("supplier-name");
    const websiteInput = document.getElementById("supplier-website");
    const noteInput = document.getElementById("supplier-note");
    const phonesList = document.getElementById("supplier-phones-list");
    const emailsList = document.getElementById("supplier-emails-list");
    const emailModalElement = document.getElementById("supplier-email-modal");
    const emailForm = document.getElementById("supplier-email-form");
    const emailFormAlert = document.getElementById("supplier-email-form-alert");
    const emailSummary = document.getElementById("supplier-email-summary");
    const emailToInput = document.getElementById("supplier-email-to");
    const emailSubjectInput = document.getElementById("supplier-email-subject");
    const emailBodyInput = document.getElementById("supplier-email-body");
    const modal = modalElement ? bootstrap.Modal.getOrCreateInstance(modalElement) : null;
    const emailModal = emailModalElement
        ? bootstrap.Modal.getOrCreateInstance(emailModalElement)
        : null;

    function selectedFilterValues(filterId) {
        return Array.from(
            document.querySelectorAll(`#${filterId} .suppliers-multi-filter-option:checked`),
        ).map((input) => input.value);
    }

    function updateMultiFilterLabel(filterElement) {
        const emptyLabel = filterElement.dataset.emptyLabel || "All";
        const labelElement = filterElement.querySelector(".suppliers-multi-filter-label");
        const checked = Array.from(
            filterElement.querySelectorAll(".suppliers-multi-filter-option:checked"),
        );
        if (!labelElement) {
            return;
        }
        if (!checked.length) {
            labelElement.textContent = emptyLabel;
            return;
        }
        if (checked.length <= 2) {
            labelElement.textContent = checked
                .map((input) => input.dataset.label || input.value)
                .join(", ");
            return;
        }
        labelElement.textContent = `${checked.length} selected`;
    }

    function applyFilters() {
        const query = (searchInput?.value || "").trim().toLowerCase();
        const categoryIds = selectedFilterValues("suppliers-filter-category");
        const subcategoryIds = selectedFilterValues("suppliers-filter-subcategory");
        let visibleCount = 0;

        tbody?.querySelectorAll("tr").forEach((row) => {
            const haystack = row.dataset.search || "";
            const rowCategoryIds = (row.dataset.categoryIds || "")
                .split(",")
                .filter(Boolean);
            const rowSubcategoryIds = (row.dataset.subcategoryIds || "")
                .split(",")
                .filter(Boolean);

            let visible = true;
            if (query && !haystack.includes(query)) {
                visible = false;
            }
            if (
                visible &&
                categoryIds.length &&
                !categoryIds.some((id) => rowCategoryIds.includes(id))
            ) {
                visible = false;
            }
            if (
                visible &&
                subcategoryIds.length &&
                !subcategoryIds.some((id) => rowSubcategoryIds.includes(id))
            ) {
                visible = false;
            }

            row.classList.toggle("d-none", !visible);
            if (visible) {
                visibleCount += 1;
            } else {
                const checkbox = row.querySelector(".supplier-select-checkbox");
                if (checkbox) {
                    checkbox.checked = false;
                }
            }
        });

        if (filterStatus) {
            filterStatus.textContent = `${visibleCount} supplier${visibleCount === 1 ? "" : "s"} shown`;
        }
        filterEmpty?.classList.toggle("d-none", visibleCount !== 0);
        syncSelectionUi();
    }

    function syncSelectionUi() {
        const visibleCheckboxes = Array.from(
            tbody?.querySelectorAll("tr:not(.d-none) .supplier-select-checkbox") || [],
        );
        const checked = visibleCheckboxes.filter((input) => input.checked);
        if (selectAllInput) {
            selectAllInput.checked =
                visibleCheckboxes.length > 0 && checked.length === visibleCheckboxes.length;
            selectAllInput.indeterminate =
                checked.length > 0 && checked.length < visibleCheckboxes.length;
        }
        if (emailButton) {
            emailButton.disabled = checked.length === 0;
        }
    }

    function selectedSupplierIds() {
        return Array.from(
            tbody?.querySelectorAll("tr:not(.d-none) .supplier-select-checkbox:checked") || [],
        ).map((input) => Number(input.value));
    }

    function syncPhoneRemoveButtons() {
        const rows = phonesList?.querySelectorAll(".supplier-phone-row") || [];
        rows.forEach((row) => {
            const removeButton = row.querySelector(".supplier-phone-remove-btn");
            if (removeButton) {
                removeButton.disabled = rows.length <= 1;
            }
        });
    }

    function syncEmailRemoveButtons() {
        const rows = emailsList?.querySelectorAll(".supplier-email-row") || [];
        rows.forEach((row) => {
            const removeButton = row.querySelector(".supplier-email-remove-btn");
            if (removeButton) {
                removeButton.disabled = rows.length <= 1;
            }
        });
    }

    function addPhoneRow({ phone = "", is_whatsapp = false } = {}) {
        if (!phonesList) {
            return;
        }
        const rowIndex = phonesList.querySelectorAll(".supplier-phone-row").length;
        const wrapper = document.createElement("div");
        wrapper.className = "supplier-phone-row border rounded p-2";
        wrapper.innerHTML = `
            <div class="row g-2 align-items-center">
                <div class="col-md-7">
                    <label class="form-label small mb-1">Phone</label>
                    <input type="text" class="form-control form-control-sm supplier-phone-input" maxlength="32" value="${window.escapeHtml?.(phone) || phone}" />
                </div>
                <div class="col-md-3">
                    <div class="form-check mt-md-4">
                        <input type="checkbox" class="form-check-input supplier-phone-whatsapp" id="supplier-phone-whatsapp-${rowIndex}" ${is_whatsapp ? "checked" : ""} />
                        <label class="form-check-label" for="supplier-phone-whatsapp-${rowIndex}">WhatsApp</label>
                    </div>
                </div>
                <div class="col-md-2 text-md-end">
                    <button type="button" class="btn btn-sm btn-outline-danger supplier-phone-remove-btn mt-md-3">Remove</button>
                </div>
            </div>
        `;
        phonesList.appendChild(wrapper);
        syncPhoneRemoveButtons();
    }

    function addEmailRow({ email = "" } = {}) {
        if (!emailsList) {
            return;
        }
        const wrapper = document.createElement("div");
        wrapper.className = "supplier-email-row border rounded p-2";
        wrapper.innerHTML = `
            <div class="row g-2 align-items-center">
                <div class="col-md-10">
                    <label class="form-label small mb-1">Email</label>
                    <input type="email" class="form-control form-control-sm supplier-email-input" maxlength="255" value="${window.escapeHtml?.(email) || email}" />
                </div>
                <div class="col-md-2 text-md-end">
                    <button type="button" class="btn btn-sm btn-outline-danger supplier-email-remove-btn mt-md-3">Remove</button>
                </div>
            </div>
        `;
        emailsList.appendChild(wrapper);
        syncEmailRemoveButtons();
    }

    function setCheckedValues(selector, values) {
        const valueSet = new Set((values || []).map(String));
        document.querySelectorAll(selector).forEach((input) => {
            input.checked = valueSet.has(String(input.value));
        });
    }

    function refreshSubcategoryVisibility() {
        const selectedCategoryIds = new Set(
            Array.from(document.querySelectorAll(".supplier-category-option:checked")).map(
                (input) => String(input.value),
            ),
        );
        document.querySelectorAll(".supplier-subcategory-option-wrap").forEach((wrap) => {
            const categoryId = String(wrap.dataset.categoryId || "");
            const visible = !selectedCategoryIds.size || selectedCategoryIds.has(categoryId);
            wrap.classList.toggle("d-none", !visible);
            if (!visible) {
                const input = wrap.querySelector(".supplier-subcategory-option");
                if (input) {
                    input.checked = false;
                }
            }
        });
    }

    function resetSupplierForm() {
        window.hideAlert?.(formAlert);
        idInput.value = "";
        nameInput.value = "";
        websiteInput.value = "";
        noteInput.value = "";
        phonesList.innerHTML = "";
        emailsList.innerHTML = "";
        setCheckedValues(".supplier-category-option", []);
        setCheckedValues(".supplier-subcategory-option", []);
        refreshSubcategoryVisibility();
        addPhoneRow();
        addEmailRow();
        modalLabel.textContent = "Add supplier";
    }

    function fillSupplierForm(row) {
        resetSupplierForm();
        idInput.value = row.dataset.id || "";
        nameInput.value = decodeURIComponent(row.dataset.name || "");
        websiteInput.value = decodeURIComponent(row.dataset.website || "");
        noteInput.value = decodeURIComponent(row.dataset.note || "");
        setCheckedValues(
            ".supplier-category-option",
            (row.dataset.categoryIds || "").split(",").filter(Boolean),
        );
        refreshSubcategoryVisibility();
        setCheckedValues(
            ".supplier-subcategory-option",
            (row.dataset.subcategoryIds || "").split(",").filter(Boolean),
        );

        phonesList.innerHTML = "";
        emailsList.innerHTML = "";
        let phones = [];
        let emails = [];
        try {
            phones = JSON.parse(decodeURIComponent(row.dataset.phones || "%5B%5D"));
        } catch {
            phones = [];
        }
        try {
            emails = JSON.parse(decodeURIComponent(row.dataset.emails || "%5B%5D"));
        } catch {
            emails = [];
        }
        if (phones.length) {
            phones.forEach((phoneRow) => addPhoneRow(phoneRow));
        } else {
            addPhoneRow();
        }
        if (emails.length) {
            emails.forEach((emailRow) => addEmailRow(emailRow));
        } else {
            addEmailRow();
        }
        modalLabel.textContent = "Edit supplier";
    }

    document.querySelectorAll(".hb-multi-filter").forEach((filterElement) => {
        filterElement.addEventListener("change", () => {
            updateMultiFilterLabel(filterElement);
            applyFilters();
        });
        updateMultiFilterLabel(filterElement);
    });

    searchInput?.addEventListener("input", applyFilters);

    selectAllInput?.addEventListener("change", () => {
        const checked = !!selectAllInput.checked;
        tbody?.querySelectorAll("tr:not(.d-none) .supplier-select-checkbox").forEach((input) => {
            input.checked = checked;
        });
        syncSelectionUi();
    });

    tbody?.addEventListener("change", (event) => {
        if (event.target.classList.contains("supplier-select-checkbox")) {
            syncSelectionUi();
        }
    });

    tbody?.addEventListener("click", (event) => {
        if (
            event.target.closest(
                "a, button, input, .hb-icon-actions, .supplier-select-checkbox",
            )
        ) {
            event.stopPropagation();
        }
    });

    document.getElementById("open-add-supplier-btn")?.addEventListener("click", () => {
        resetSupplierForm();
    });

    document.getElementById("supplier-add-phone-btn")?.addEventListener("click", () => {
        addPhoneRow();
    });
    document.getElementById("supplier-add-email-btn")?.addEventListener("click", () => {
        addEmailRow();
    });

    phonesList?.addEventListener("click", (event) => {
        if (!event.target.closest(".supplier-phone-remove-btn")) {
            return;
        }
        event.target.closest(".supplier-phone-row")?.remove();
        if (!phonesList.querySelector(".supplier-phone-row")) {
            addPhoneRow();
        }
        syncPhoneRemoveButtons();
    });

    emailsList?.addEventListener("click", (event) => {
        if (!event.target.closest(".supplier-email-remove-btn")) {
            return;
        }
        event.target.closest(".supplier-email-row")?.remove();
        if (!emailsList.querySelector(".supplier-email-row")) {
            addEmailRow();
        }
        syncEmailRemoveButtons();
    });

    document.getElementById("supplier-categories-list")?.addEventListener("change", (event) => {
        if (event.target.classList.contains("supplier-category-option")) {
            refreshSubcategoryVisibility();
        }
    });

    document.getElementById("supplier-subcategories-list")?.addEventListener("change", (event) => {
        if (!event.target.classList.contains("supplier-subcategory-option")) {
            return;
        }
        if (!event.target.checked) {
            return;
        }
        const categoryId = event.target.dataset.categoryId;
        const categoryInput = document.querySelector(
            `.supplier-category-option[value="${categoryId}"]`,
        );
        if (categoryInput && !categoryInput.checked) {
            categoryInput.checked = true;
            refreshSubcategoryVisibility();
            event.target.checked = true;
        }
    });

    document.querySelectorAll(".supplier-edit-btn").forEach((button) => {
        button.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            const row = button.closest("tr");
            if (!row) {
                return;
            }
            fillSupplierForm(row);
            modal?.show();
        });
    });

    document.querySelectorAll(".supplier-delete-btn").forEach((button) => {
        button.addEventListener("click", async (event) => {
            event.preventDefault();
            event.stopPropagation();
            const row = button.closest("tr");
            if (!row) {
                return;
            }
            const confirmed = await window.showConfirm?.({
                title: "Delete supplier",
                description: `Delete “${row.dataset.sortName || "this supplier"}”?`,
                choices: [
                    { label: "Cancel", value: false },
                    { label: "Delete", value: true, variant: "danger" },
                ],
            });
            if (!confirmed) {
                return;
            }
            try {
                const response = await fetch(`/api/suppliers/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });
                if (response.status === 204) {
                    window.location.reload();
                    return;
                }
                const data = await response.json().catch(() => ({}));
                window.showAlert?.(
                    pageAlert,
                    data.error || "Could not delete supplier",
                    "danger",
                );
            } catch {
                window.showAlert?.(pageAlert, "Could not delete supplier", "danger");
            }
        });
    });

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert?.(formAlert);

        const phones = [];
        phonesList?.querySelectorAll(".supplier-phone-row").forEach((row) => {
            const phone = row.querySelector(".supplier-phone-input")?.value?.trim() || "";
            if (!phone) {
                return;
            }
            phones.push({
                phone,
                is_whatsapp: !!row.querySelector(".supplier-phone-whatsapp")?.checked,
            });
        });
        const emails = [];
        emailsList?.querySelectorAll(".supplier-email-row").forEach((row) => {
            const email = row.querySelector(".supplier-email-input")?.value?.trim() || "";
            if (!email) {
                return;
            }
            emails.push({ email });
        });
        const category_ids = Array.from(
            document.querySelectorAll(".supplier-category-option:checked"),
        ).map((input) => Number(input.value));
        const subcategory_ids = Array.from(
            document.querySelectorAll(".supplier-subcategory-option:checked"),
        ).map((input) => Number(input.value));

        if (!phones.length && !emails.length) {
            window.showAlert?.(formAlert, "Add at least one phone number or email.", "danger");
            return;
        }
        if (!category_ids.length) {
            window.showAlert?.(formAlert, "Select at least one category.", "danger");
            return;
        }
        if (!subcategory_ids.length) {
            window.showAlert?.(formAlert, "Select at least one subcategory.", "danger");
            return;
        }

        const id = idInput.value.trim();
        const payload = {
            name: nameInput.value.trim() || null,
            website: websiteInput.value.trim() || null,
            note: noteInput.value.trim() || null,
            phones,
            emails,
            category_ids,
            subcategory_ids,
        };
        if (id) {
            payload.id = Number(id);
        }

        const submitButton = document.getElementById("supplier-form-submit");
        if (submitButton) {
            submitButton.disabled = true;
        }
        try {
            const response = await fetch("/api/suppliers", {
                method: id ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify(payload),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                window.showAlert?.(
                    formAlert,
                    data.error || "Could not save supplier",
                    "danger",
                );
                return;
            }
            modal?.hide();
            window.location.reload();
        } catch {
            window.showAlert?.(formAlert, "Could not save supplier", "danger");
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
            }
        }
    });

    function updateEmailSummary() {
        const emailAllInput = document.getElementById("supplier-email-all");
        const useAll = !!emailAllInput?.checked;
        const ids = useAll
            ? Array.from(tbody?.querySelectorAll("tr[data-id]") || []).map((row) =>
                  Number(row.dataset.id),
              )
            : selectedSupplierIds();

        let withoutEmail = 0;
        let bccCount = 0;
        const seen = new Set();
        ids.forEach((id) => {
            const row = tbody?.querySelector(`tr[data-id="${id}"]`);
            const emails = (row?.dataset.emailList || "")
                .split(",")
                .map((email) => email.trim().toLowerCase())
                .filter(Boolean);
            if (!emails.length) {
                withoutEmail += 1;
                return;
            }
            emails.forEach((email) => {
                if (!seen.has(email)) {
                    seen.add(email);
                    bccCount += 1;
                }
            });
        });

        if (emailSummary) {
            const scopeLabel = useAll ? "all suppliers" : `${ids.length} selected`;
            emailSummary.textContent = `${scopeLabel} · ${bccCount} BCC address${bccCount === 1 ? "" : "es"} · ${withoutEmail} without email skipped`;
        }
        emailForm.dataset.supplierIds = ids.join(",");
        emailForm.dataset.all = useAll ? "1" : "0";
    }

    emailButton?.addEventListener("click", () => {
        const ids = selectedSupplierIds();
        if (!ids.length) {
            return;
        }
        window.hideAlert?.(emailFormAlert);
        emailToInput.value = "";
        emailSubjectInput.value = "";
        emailBodyInput.value = "";
        const emailAllInput = document.getElementById("supplier-email-all");
        if (emailAllInput) {
            emailAllInput.checked = false;
        }
        updateEmailSummary();
        emailModal?.show();
    });

    document.getElementById("supplier-email-all")?.addEventListener("change", () => {
        updateEmailSummary();
    });

    emailForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert?.(emailFormAlert);
        const useAll = emailForm.dataset.all === "1";
        const supplier_ids = (emailForm.dataset.supplierIds || "")
            .split(",")
            .map((value) => Number(value))
            .filter((value) => Number.isInteger(value) && value > 0);
        const payload = {
            to: emailToInput.value.trim(),
            subject: emailSubjectInput.value.trim(),
            body: emailBodyInput.value.trim(),
            ...(useAll ? { all: true } : { supplier_ids }),
        };
        if (!payload.to || !payload.subject || !payload.body) {
            window.showAlert?.(emailFormAlert, "To, subject, and body are required.", "danger");
            return;
        }

        const submitButton = document.getElementById("supplier-email-form-submit");
        if (submitButton) {
            submitButton.disabled = true;
        }
        try {
            const response = await fetch("/api/suppliers/email", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify(payload),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                window.showAlert?.(
                    emailFormAlert,
                    data.error || "Could not send email",
                    "danger",
                );
                return;
            }
            emailModal?.hide();
            window.showAlert?.(
                pageAlert,
                data.message ||
                    `Email queued to ${data.bcc_count || 0} address${data.bcc_count === 1 ? "" : "es"}`,
                "success",
            );
        } catch {
            window.showAlert?.(emailFormAlert, "Could not send email", "danger");
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
            }
        }
    });

    window.bindSortableHeaders?.(document.getElementById("suppliers-table"));
    applyFilters();
});
