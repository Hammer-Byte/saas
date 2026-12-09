document.addEventListener("DOMContentLoaded", () => {
    const pageAlert = document.getElementById("supplier-alert");
    const form = document.getElementById("supplier-form");
    const formAlert = document.getElementById("supplier-form-alert");
    const phonesList = document.getElementById("supplier-phones-list");
    const emailsList = document.getElementById("supplier-emails-list");
    const detail = window.__SUPPLIER_DETAIL__ || {};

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
                        <input type="checkbox" class="form-check-input supplier-phone-whatsapp" id="supplier-detail-phone-whatsapp-${rowIndex}" ${is_whatsapp ? "checked" : ""} />
                        <label class="form-check-label" for="supplier-detail-phone-whatsapp-${rowIndex}">WhatsApp</label>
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

    function populateContactRows() {
        phonesList.innerHTML = "";
        emailsList.innerHTML = "";
        const phones = detail.phones || [];
        const emails = detail.emails || [];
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
        refreshSubcategoryVisibility();
    }

    document.getElementById("open-edit-supplier-btn")?.addEventListener("click", () => {
        window.hideAlert?.(formAlert);
        populateContactRows();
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
        if (!event.target.classList.contains("supplier-subcategory-option") || !event.target.checked) {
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

    document.getElementById("delete-supplier-btn")?.addEventListener("click", async () => {
        const confirmed = await window.showConfirm?.({
            title: "Delete supplier",
            description: "Delete this supplier permanently?",
            choices: [
                { label: "Cancel", value: false },
                { label: "Delete", value: true, variant: "danger" },
            ],
        });
        if (!confirmed) {
            return;
        }
        try {
            const response = await fetch(`/api/suppliers/${detail.id}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            if (response.status === 204) {
                window.location.href = "/app/suppliers/list";
                return;
            }
            const data = await response.json().catch(() => ({}));
            window.showAlert?.(pageAlert, data.error || "Could not delete supplier", "danger");
        } catch {
            window.showAlert?.(pageAlert, "Could not delete supplier", "danger");
        }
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

        const payload = {
            id: Number(document.getElementById("supplier-id")?.value || detail.id),
            name: document.getElementById("supplier-name")?.value?.trim() || null,
            website: document.getElementById("supplier-website")?.value?.trim() || null,
            note: document.getElementById("supplier-note")?.value?.trim() || null,
            phones,
            emails,
            category_ids,
            subcategory_ids,
        };

        const submitButton = document.getElementById("supplier-form-submit");
        if (submitButton) {
            submitButton.disabled = true;
        }
        try {
            const response = await fetch("/api/suppliers", {
                method: "PATCH",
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
            window.location.reload();
        } catch {
            window.showAlert?.(formAlert, "Could not save supplier", "danger");
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
            }
        }
    });

    populateContactRows();
});
