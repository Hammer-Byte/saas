(() => {
    const pane = document.getElementById("user-smtp-pane");
    const modalElement = document.getElementById("user-smtp-modal");
    if (!pane || !modalElement) return;

    const userId = Number(document.getElementById("user-detail-form")?.dataset.userId || 0);
    const canManage = pane.dataset.canManage === "1";
    const pageAlert = document.getElementById("user-smtp-alert");
    const tbody = document.getElementById("user-smtp-tbody");
    const emptyState = document.getElementById("user-smtp-empty");
    const addButton = document.getElementById("user-smtp-add-btn");
    const form = document.getElementById("user-smtp-form");
    const modalAlert = document.getElementById("user-smtp-form-alert");
    const submitButton = document.getElementById("user-smtp-form-submit");
    const modalTestButton = document.getElementById("user-smtp-modal-test-btn");
    const modalTitle = document.getElementById("user-smtp-modal-label");
    const passwordRequiredMark = document.getElementById("user-smtp-password-required");
    const passwordHelp = document.getElementById("user-smtp-password-help");
    const modal = window.bootstrap?.Modal.getOrCreateInstance(modalElement);

    const field = (name) => document.getElementById(`user-smtp-${name}`);
    const baseUrl = `/api/users/${userId}/smtp-accounts`;
    let accounts = JSON.parse(document.getElementById("user-smtp-initial")?.textContent || "[]");
    let editingAccountId = null;

    async function request(url, { method = "GET", body } = {}) {
        const response = await fetch(url, {
            method,
            credentials: "same-origin",
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, data };
    }

    function statusBadge(account) {
        if (account.last_test_ok == null) {
            return '<span class="badge text-bg-secondary">Not tested</span>';
        }
        return account.last_test_ok
            ? '<span class="badge text-bg-success">Working</span>'
            : '<span class="badge text-bg-danger">Failed</span>';
    }

    function render() {
        emptyState.classList.toggle("d-none", accounts.length > 0);
        tbody.innerHTML = accounts
            .map((account) => {
                const esc = window.escapeHtml;
                const defaultBadge = account.is_default
                    ? ' <span class="badge text-bg-primary">Default</span>'
                    : "";
                const from = account.from_name
                    ? `${esc(account.from_name)} &lt;${esc(account.from_email)}&gt;`
                    : esc(account.from_email);
                const actions = canManage
                    ? `
                        <button type="button" class="btn btn-sm btn-outline-secondary" data-action="test" data-id="${account.id}">Test</button>
                        <button type="button" class="btn btn-sm btn-outline-secondary" data-action="edit" data-id="${account.id}">Edit</button>
                        ${account.is_default ? "" : `<button type="button" class="btn btn-sm btn-outline-secondary" data-action="default" data-id="${account.id}">Make default</button>`}
                        <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${account.id}">Delete</button>`
                    : "";
                return `
                    <tr>
                        <td>${esc(account.label)}${defaultBadge}</td>
                        <td>${esc(account.host)}:${account.port}${account.secure ? " (SSL)" : ""}</td>
                        <td>${esc(account.username)}</td>
                        <td>${from}</td>
                        <td>${statusBadge(account)}</td>
                        <td class="text-end text-nowrap">${actions}</td>
                    </tr>`;
            })
            .join("");
    }

    function openModal(account) {
        editingAccountId = account?.id ?? null;
        hideAlert(modalAlert);
        form.reset();
        modalTitle.textContent = account ? "Edit SMTP account" : "Add SMTP account";
        passwordRequiredMark.classList.toggle("d-none", !!account);
        passwordHelp.classList.toggle("d-none", !account);
        field("port").value = account?.port ?? 587;
        field("label").value = account?.label ?? "";
        field("from-name").value = account?.from_name ?? "";
        field("host").value = account?.host ?? "";
        field("secure").checked = !!account?.secure;
        field("username").value = account?.username ?? "";
        field("from-email").value = account?.from_email ?? "";
        modal.show();
    }

    function readForm() {
        return {
            label: field("label").value.trim(),
            host: field("host").value.trim(),
            port: Number(field("port").value),
            secure: field("secure").checked,
            username: field("username").value.trim(),
            from_name: field("from-name").value.trim(),
            from_email: field("from-email").value.trim(),
        };
    }

    function validate(values, password) {
        if (!values.label || !values.host || !values.username || !values.from_email) {
            return "Label, host, username and from email are required.";
        }
        if (!(values.port >= 1 && values.port <= 65535)) return "Enter a valid port.";
        if (!editingAccountId && !password) return "Password is required.";
        return null;
    }

    async function testFromModal() {
        hideAlert(modalAlert);
        const values = readForm();
        const password = field("password").value;
        const error = validate(values, password);
        if (error) {
            showAlert(modalAlert, error, "danger");
            return;
        }
        modalTestButton.disabled = true;
        modalTestButton.textContent = "Testing…";
        try {
            const to = field("test-to").value.trim();
            const { ok, data } = await request(`${baseUrl}/test`, {
                method: "POST",
                body: {
                    ...values,
                    ...(password ? { password } : {}),
                    ...(editingAccountId ? { account_id: editingAccountId } : {}),
                    ...(to ? { to } : {}),
                },
            });
            if (ok && data.accounts) {
                accounts = data.accounts;
                render();
            }
            showAlert(modalAlert, ok ? data.message : data.error || "SMTP test failed.", ok ? "success" : "danger");
        } catch (error) {
            console.error(error);
            showAlert(modalAlert, "SMTP test failed.", "danger");
        } finally {
            modalTestButton.disabled = false;
            modalTestButton.textContent = "Test connection";
        }
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(modalAlert);
        const values = readForm();
        const password = field("password").value;
        const error = validate(values, password);
        if (error) {
            showAlert(modalAlert, error, "danger");
            return;
        }
        submitButton.disabled = true;
        try {
            const { ok, data } = await request(
                editingAccountId ? `${baseUrl}/${editingAccountId}` : baseUrl,
                {
                    method: editingAccountId ? "PATCH" : "POST",
                    body: { ...values, ...(password ? { password } : {}) },
                },
            );
            if (!ok) {
                showAlert(modalAlert, data.error || "Failed to save SMTP account.", "danger");
                return;
            }
            accounts = data.accounts;
            render();
            modal.hide();
            showAlert(pageAlert, data.message, "success");
        } catch (error) {
            console.error(error);
            showAlert(modalAlert, "Failed to save SMTP account.", "danger");
        } finally {
            submitButton.disabled = false;
        }
    });

    tbody.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;
        const accountId = Number(button.dataset.id);
        const account = accounts.find((item) => item.id === accountId);
        if (!account) return;
        hideAlert(pageAlert);

        if (button.dataset.action === "edit") {
            openModal(account);
            return;
        }

        if (button.dataset.action === "delete") {
            const confirmed = await window.showConfirm?.({
                title: "Delete SMTP account?",
                description: `"${account.label}" will be removed permanently.`,
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) return;
        }

        const call = {
            test: () => request(`${baseUrl}/test`, { method: "POST", body: { account_id: accountId } }),
            default: () => request(`${baseUrl}/${accountId}/default`, { method: "PATCH" }),
            delete: () => request(`${baseUrl}/${accountId}`, { method: "DELETE" }),
        }[button.dataset.action];

        button.disabled = true;
        const originalLabel = button.textContent;
        if (button.dataset.action === "test") button.textContent = "Testing…";
        try {
            const { ok, data } = await call();
            if (data.accounts) {
                accounts = data.accounts;
                render();
            }
            showAlert(pageAlert, ok ? data.message : data.error || "Request failed.", ok ? "success" : "danger");
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Request failed.", "danger");
        } finally {
            button.disabled = false;
            button.textContent = originalLabel;
        }
    });

    field("port").addEventListener("input", () => {
        const port = Number(field("port").value);
        if (port === 465) field("secure").checked = true;
        if (port === 587) field("secure").checked = false;
    });

    modalTestButton.addEventListener("click", testFromModal);
    addButton?.addEventListener("click", () => openModal(null));
    render();
})();
