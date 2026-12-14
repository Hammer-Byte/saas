(() => {
    const pageAlert =
        document.getElementById("gem-vendors-alert") ||
        document.getElementById("gem-scanner-alert");

    const vendorForm = document.getElementById("vendor-form");
    const vendorFormAlert = document.getElementById("vendor-form-alert");
    const vendorModalLabel = document.getElementById("vendor-modal-label");
    const vendorSubmitButton = document.getElementById("vendor-submit-btn");
    const openAddVendorButton = document.getElementById("open-add-vendor-btn");
    const vendorIdInput = document.getElementById("vendor-id");
    const vendorNameInput = document.getElementById("vendor-name");
    const vendorWebsiteInput = document.getElementById("vendor-website");
    const vendorDescriptionInput = document.getElementById("vendor-description");
    const vendorActiveInput = document.getElementById("vendor-active");
    const vendorPendingActionInput = document.getElementById("vendor-pending-action");
    const vendorEmailsList = document.getElementById("vendor-emails-list");
    const vendorPhonesList = document.getElementById("vendor-phones-list");
    const vendorEmailAddButton = document.getElementById("vendor-email-add-btn");
    const vendorPhoneAddButton = document.getElementById("vendor-phone-add-btn");

    function addEmailRow(value = "") {
        if (!vendorEmailsList) return;
        const wrap = document.createElement("div");
        wrap.className = "input-group mb-2 vendor-email-row";
        wrap.innerHTML = `
            <input type="email" class="form-control vendor-email-input" maxlength="255" placeholder="name@example.com" value="" />
            <button type="button" class="btn btn-outline-danger vendor-email-remove" aria-label="Remove email">Remove</button>
        `;
        wrap.querySelector(".vendor-email-input").value = value;
        vendorEmailsList.appendChild(wrap);
    }

    function addPhoneRow(phone = { number: "", whatsapp: false }) {
        if (!vendorPhonesList) return;
        const wrap = document.createElement("div");
        wrap.className = "d-flex flex-wrap align-items-center gap-2 mb-2 vendor-phone-row";
        const switchId = `vendor-phone-wa-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        wrap.innerHTML = `
            <input type="text" class="form-control vendor-phone-input" maxlength="64" placeholder="Phone number" style="min-width: 12rem; flex: 1;" />
            <div class="form-check form-switch mb-0">
                <input class="form-check-input vendor-phone-whatsapp" type="checkbox" role="switch" id="${switchId}" />
                <label class="form-check-label" for="${switchId}">WhatsApp</label>
            </div>
            <button type="button" class="btn btn-outline-danger btn-sm vendor-phone-remove" aria-label="Remove phone">Remove</button>
        `;
        wrap.querySelector(".vendor-phone-input").value = phone.number || "";
        wrap.querySelector(".vendor-phone-whatsapp").checked = !!phone.whatsapp;
        vendorPhonesList.appendChild(wrap);
    }

    function resetContactRows({ emails = [""], phones = [{ number: "", whatsapp: false }] } = {}) {
        if (vendorEmailsList) vendorEmailsList.innerHTML = "";
        if (vendorPhonesList) vendorPhonesList.innerHTML = "";
        (emails.length ? emails : [""]).forEach((email) => addEmailRow(email));
        (phones.length ? phones : [{ number: "", whatsapp: false }]).forEach((phone) =>
            addPhoneRow(phone),
        );
    }

    function collectedEmails() {
        if (!vendorEmailsList) return [];
        return [...vendorEmailsList.querySelectorAll(".vendor-email-input")]
            .map((input) => input.value.trim())
            .filter(Boolean);
    }

    function collectedPhones() {
        if (!vendorPhonesList) return [];
        return [...vendorPhonesList.querySelectorAll(".vendor-phone-row")]
            .map((row) => ({
                number: row.querySelector(".vendor-phone-input")?.value.trim() || "",
                whatsapp: !!row.querySelector(".vendor-phone-whatsapp")?.checked,
            }))
            .filter((phone) => phone.number);
    }

    function openAddVendorModal() {
        vendorForm?.reset();
        if (vendorIdInput) vendorIdInput.value = "";
        if (vendorActiveInput) vendorActiveInput.checked = true;
        if (vendorPendingActionInput) vendorPendingActionInput.value = "";
        if (vendorDescriptionInput) vendorDescriptionInput.value = "";
        hideAlert(vendorFormAlert);
        if (vendorModalLabel) vendorModalLabel.textContent = "Add vendor";
        resetContactRows();
    }

    openAddVendorButton?.addEventListener("click", openAddVendorModal);
    vendorEmailAddButton?.addEventListener("click", () => addEmailRow(""));
    vendorPhoneAddButton?.addEventListener("click", () => addPhoneRow());

    vendorEmailsList?.addEventListener("click", (event) => {
        if (!event.target.closest(".vendor-email-remove")) return;
        const row = event.target.closest(".vendor-email-row");
        if (!row) return;
        if (vendorEmailsList.querySelectorAll(".vendor-email-row").length <= 1) {
            row.querySelector(".vendor-email-input").value = "";
            return;
        }
        row.remove();
    });

    vendorPhonesList?.addEventListener("click", (event) => {
        if (!event.target.closest(".vendor-phone-remove")) return;
        const row = event.target.closest(".vendor-phone-row");
        if (!row) return;
        if (vendorPhonesList.querySelectorAll(".vendor-phone-row").length <= 1) {
            row.querySelector(".vendor-phone-input").value = "";
            row.querySelector(".vendor-phone-whatsapp").checked = false;
            return;
        }
        row.remove();
    });

    const categoryFilter = document.getElementById("gem-vendors-category-filter");
    const vendorsTbody = document.getElementById("vendors-tbody");
    const vendorsTableWrap = document.getElementById("gem-vendors-table-wrap");
    const vendorsFilterEmpty = document.getElementById("gem-vendors-filter-empty");

    function applyCategoryFilter() {
        if (!vendorsTbody) return;
        const selected = String(categoryFilter?.value || "").trim();
        let visible = 0;
        for (const row of vendorsTbody.querySelectorAll("tr[data-id]")) {
            const ids = String(row.dataset.categoryIds || "")
                .split(",")
                .map((value) => value.trim())
                .filter(Boolean);
            const show = !selected || ids.includes(selected);
            row.classList.toggle("d-none", !show);
            if (show) visible += 1;
        }
        vendorsTableWrap?.classList.toggle("d-none", visible === 0);
        vendorsFilterEmpty?.classList.toggle("d-none", visible > 0);
    }

    categoryFilter?.addEventListener("change", applyCategoryFilter);

    vendorForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(vendorFormAlert);
        const name = String(vendorNameInput?.value || "").trim();
        const website = String(vendorWebsiteInput?.value || "").trim();
        const description = String(vendorDescriptionInput?.value || "").trim();
        const active = !!vendorActiveInput?.checked;
        const pending_action = String(vendorPendingActionInput?.value || "").trim();
        const emails = collectedEmails();
        const phones = collectedPhones();
        if (!name) {
            showAlert(vendorFormAlert, "Name is required.", "danger");
            return;
        }
        if (!emails.length) {
            showAlert(vendorFormAlert, "At least one email is required.", "danger");
            return;
        }
        if (!phones.length) {
            showAlert(vendorFormAlert, "At least one phone number is required.", "danger");
            return;
        }
        if (vendorSubmitButton) vendorSubmitButton.disabled = true;
        try {
            const response = await fetch("/api/gem-vendors", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    website,
                    description,
                    active,
                    pending_action,
                    emails,
                    phones,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(vendorFormAlert, data.error || "Failed to save vendor.", "danger");
                return;
            }
            if (data.vendor?.id) {
                window.location.href = `/app/gem-vendors/${data.vendor.id}`;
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
})();
