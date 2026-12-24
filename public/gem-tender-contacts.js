(() => {
    const page = window.__GEM_TENDER_CONTACTS__;
    if (!page) return;

    const state = { contacts: page.contacts || [] };
    const tbody = document.getElementById("gem-tender-contacts-tbody");
    const emptyState = document.getElementById("gem-tender-contacts-empty");
    const tableWrap = document.getElementById("gem-tender-contacts-table-wrap");
    const tabAlert = document.getElementById("gem-tender-contacts-alert");
    const modalElement = document.getElementById("gem-tender-contact-modal");
    const form = document.getElementById("gem-tender-contact-form");
    const modalAlert = document.getElementById("gem-tender-contact-alert");
    const saveBtn = document.getElementById("gem-tender-contact-save-btn");

    function syncEmailRecipients() {
        if (window.__GEM_TENDER_EMAILS__) {
            window.__GEM_TENDER_EMAILS__.contactEmails = state.contacts
                .map((contact) => contact.email)
                .filter(Boolean);
        }
    }

    function renderPhone(contact) {
        const info = contact.phone_info;
        if (!contact.phone) return "—";
        if (!info) return window.escapeHtml(contact.phone);
        const whatsapp = info.whatsapp_url
            ? `<a href="${window.escapeHtml(info.whatsapp_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-success ms-1">WhatsApp</a>`
            : "";
        return `<span class="fw-semibold">${window.escapeHtml(info.display)}</span>
            <a href="${window.escapeHtml(info.tel_url)}" class="btn btn-sm btn-outline-primary ms-1">Call</a>${whatsapp}`;
    }

    function renderContacts() {
        const hasContacts = state.contacts.length > 0;
        emptyState.classList.toggle("d-none", hasContacts);
        tableWrap.classList.toggle("d-none", !hasContacts);
        tbody.innerHTML = state.contacts
            .map((contact) => {
                const badge =
                    contact.source === "ai"
                        ? '<span class="badge text-bg-info">AI</span>'
                        : '<span class="badge text-bg-secondary">Manual</span>';
                const email = contact.email
                    ? `<a href="mailto:${window.escapeHtml(contact.email)}">${window.escapeHtml(contact.email)}</a>`
                    : "—";
                const actions = page.canEdit
                    ? window.renderIconActionsHtml({
                          edit: false,
                          deleteClass: "gem-contact-delete-btn",
                          deleteTitle: "Delete contact",
                          deleteAttrs: `data-id="${contact.id}"`,
                      })
                    : "";
                return `<tr>
                    <td>${window.escapeHtml(contact.name || "—")}</td>
                    <td>${window.escapeHtml(contact.designation || "—")}</td>
                    <td class="text-break">${email}</td>
                    <td class="text-nowrap">${renderPhone(contact)}</td>
                    <td>${badge}</td>
                    <td class="text-end">${actions}</td>
                </tr>`;
            })
            .join("");
        syncEmailRecipients();
    }

    async function reload() {
        const response = await fetch(`/api/gem-tender-contacts?gem_tender_id=${page.tenderId}`);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || body.message || "Could not load contacts.");
        state.contacts = body.data || body.contacts || [];
        renderContacts();
    }

    tbody.addEventListener("click", async (event) => {
        const button = event.target.closest(".gem-contact-delete-btn");
        if (!button) return;
        const confirmed = await window.showConfirm({
            title: "Delete contact?",
            description: "This contact will be removed from the tender.",
            choices: [
                { label: "Cancel", value: false, variant: "outline-secondary" },
                { label: "Delete", value: true, variant: "danger" },
            ],
        });
        if (!confirmed) return;
        try {
            const response = await fetch(`/api/gem-tender-contacts/${button.dataset.id}`, { method: "DELETE" });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(body.error || body.message || "Could not delete the contact.");
            await reload();
            window.hideAlert(tabAlert);
        } catch (error) {
            window.showAlert(tabAlert, error.message, "danger");
        }
    });

    modalElement?.addEventListener("show.bs.modal", () => {
        form.reset();
        window.hideAlert(modalAlert);
    });

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        window.hideAlert(modalAlert);
        const payload = {
            gem_tender_id: page.tenderId,
            name: form.elements.name.value.trim(),
            designation: form.elements.designation.value.trim(),
            email: form.elements.email.value.trim(),
            phone: form.elements.phone.value.trim(),
        };
        saveBtn.disabled = true;
        try {
            const response = await fetch("/api/gem-tender-contacts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(body.error || body.message || "Could not add the contact.");
            window.bootstrap.Modal.getOrCreateInstance(modalElement).hide();
            await reload();
        } catch (error) {
            window.showAlert(modalAlert, error.message, "danger");
        } finally {
            saveBtn.disabled = false;
        }
    });

    renderContacts();
})();
