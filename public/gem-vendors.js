(() => {
    const pageAlert = document.getElementById("gem-vendors-alert") || document.getElementById("gem-ai-rules-alert") || document.getElementById("gem-scanner-alert");

    const vendorForm = document.getElementById("vendor-form");
    const vendorFormAlert = document.getElementById("vendor-form-alert");
    const vendorModalElement = document.getElementById("vendor-modal");
    const vendorModalLabel = document.getElementById("vendor-modal-label");
    const vendorSubmitButton = document.getElementById("vendor-submit-btn");
    const openAddVendorButton = document.getElementById("open-add-vendor-btn");
    const vendorsTbody = document.getElementById("vendors-tbody");
    const vendorIdInput = document.getElementById("vendor-id");
    const vendorNameInput = document.getElementById("vendor-name");
    const vendorWebsiteInput = document.getElementById("vendor-website");
    const vendorEmailsList = document.getElementById("vendor-emails-list");
    const vendorPhonesList = document.getElementById("vendor-phones-list");
    const vendorEmailAddButton = document.getElementById("vendor-email-add-btn");
    const vendorPhoneAddButton = document.getElementById("vendor-phone-add-btn");

    function decodeJsonAttr(value) {
        if (!value) return [];
        try {
            return JSON.parse(decodeURIComponent(value));
        } catch {
            try {
                return JSON.parse(value);
            } catch {
                return [];
            }
        }
    }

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
        (phones.length ? phones : [{ number: "", whatsapp: false }]).forEach((phone) => addPhoneRow(phone));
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
        hideAlert(vendorFormAlert);
        if (vendorModalLabel) vendorModalLabel.textContent = "Add vendor";
        resetContactRows();
    }

    function openEditVendorModal(row) {
        hideAlert(vendorFormAlert);
        if (vendorModalLabel) vendorModalLabel.textContent = "Edit vendor";
        if (vendorIdInput) vendorIdInput.value = row.dataset.id || "";
        if (vendorNameInput) vendorNameInput.value = row.dataset.name || "";
        if (vendorWebsiteInput) vendorWebsiteInput.value = row.dataset.website || "";
        resetContactRows({
            emails: decodeJsonAttr(row.dataset.emails),
            phones: decodeJsonAttr(row.dataset.phones),
        });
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
        const website = String(vendorWebsiteInput?.value || "").trim();
        const emails = collectedEmails();
        const phones = collectedPhones();
        const isEdit = Number.isInteger(vendorId) && vendorId > 0;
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
            const response = await fetch(
                isEdit ? `/api/gem-vendors/${vendorId}` : "/api/gem-vendors",
                {
                    method: isEdit ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name, website, emails, phones }),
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
})();
