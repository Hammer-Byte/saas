(() => {
    const form = document.getElementById("user-detail-form");
    const pageAlert = document.getElementById("user-alert");
    const editButton = document.getElementById("edit-user-btn");
    const saveButton = document.getElementById("save-user-btn");
    const cancelButton = document.getElementById("cancel-edit-user-btn");
    const loginMethodSelect = document.getElementById("user-login-method");
    const passwordWrap = document.getElementById("user-password-wrap");
    const passwordInput = document.getElementById("user-password");
    const passwordHelp = document.getElementById("user-password-help");
    const loginActiveInput = document.getElementById("user-login-active");
    const roleCheckboxes = Array.from(document.querySelectorAll(".user-role-checkbox"));
    const detailActions = document.getElementById("user-detail-actions");
    const contractsPane = document.getElementById("user-contracts-pane");
    const notificationsPane = document.getElementById("user-notifications-pane");
    const notificationPrefsAlert = document.getElementById("user-notification-prefs-alert");
    const notificationPrefsLoading = document.getElementById("user-notification-prefs-loading");
    const notificationPrefsBody = document.getElementById("user-notification-prefs-body");
    const notificationCategoryTabs = document.getElementById("user-notification-category-tabs");
    const notificationCategoryPanes = document.getElementById("user-notification-category-panes");
    const saveNotificationPrefsBtn = document.getElementById("save-notification-prefs-btn");
    const projectRateProject = document.getElementById("user-project-rate-project");
    const projectRateValue = document.getElementById("user-project-rate-value");
    const projectRateSaveBtn = document.getElementById("user-project-rate-save-btn");
    const projectRatesTbody = document.getElementById("user-project-rates-tbody");

    if (!form) {
        return;
    }

    const userId = Number(form.dataset.userId || 0);
    let notificationPrefsLoaded = false;
    let isLoadingNotificationPrefs = false;
    const editableNames = [
        "full_name",
        "email",
        "personal_email",
        "phone",
        "hourly_rate",
        "login_method",
        "password",
        "login_active",
    ];
    const userRoleIds = new Map();
    let snapshot = null;
    let editing = false;

    for (const checkbox of roleCheckboxes) {
        const roleId = Number(checkbox.dataset.roleId || 0);
        const mappingId = Number(checkbox.dataset.mappingId || 0);
        if (roleId && mappingId) {
            userRoleIds.set(roleId, mappingId);
        }
    }

    function getField(name) {
        return form.elements.namedItem(name);
    }

    function getLoginEmailValue() {
        const selected = form.querySelector('input[name="login_email"]:checked');
        return selected?.value === "personal" ? "personal" : "professional";
    }

    function setLoginEmailValue(value) {
        const loginEmail = value === "personal" ? "personal" : "professional";
        const professionalRadio = form.querySelector('input[name="login_email"][value="professional"]');
        const personalRadio = form.querySelector('input[name="login_email"][value="personal"]');
        if (professionalRadio) professionalRadio.checked = loginEmail === "professional";
        if (personalRadio) personalRadio.checked = loginEmail === "personal";
    }

    function syncPasswordField() {
        const method = loginMethodSelect?.value || "otp";
        passwordWrap?.classList.toggle("d-none", method === "otp");
        if (passwordInput && method === "otp") {
            passwordInput.value = "";
        }
        if (passwordHelp) {
            passwordHelp.textContent =
                method === "otp"
                    ? "Not used for OTP-only login."
                    : "Leave blank to keep the current password.";
        }
    }

    function readSnapshot() {
        const values = {
            login_email: getLoginEmailValue(),
            roles: {},
        };
        for (const name of editableNames) {
            const field = getField(name);
            if (!field) continue;
            if (field.type === "checkbox") {
                values[name] = field.checked;
            } else {
                values[name] = field.value ?? "";
            }
        }
        for (const checkbox of roleCheckboxes) {
            values.roles[checkbox.dataset.roleId] = checkbox.checked;
        }
        return values;
    }

    function applySnapshot(values) {
        if (!values) return;
        for (const name of editableNames) {
            const field = getField(name);
            if (!field) continue;
            if (field.type === "checkbox") {
                field.checked = Boolean(values[name]);
            } else if (name !== "password") {
                field.value = values[name] ?? "";
            } else {
                field.value = "";
            }
        }
        setLoginEmailValue(values.login_email || "professional");
        for (const checkbox of roleCheckboxes) {
            checkbox.checked = Boolean(values.roles?.[checkbox.dataset.roleId]);
        }
        syncPasswordField();
    }

    function setProjectRateControlsEnabled(enabled) {
        if (projectRateProject) projectRateProject.disabled = !enabled;
        if (projectRateValue) projectRateValue.disabled = !enabled;
        if (projectRateSaveBtn) projectRateSaveBtn.disabled = !enabled;
        for (const button of document.querySelectorAll(".user-project-rate-delete-btn")) {
            button.disabled = !enabled;
        }
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
    }

    function renderProjectRates(rates) {
        if (!projectRatesTbody) return;
        const rows = Array.isArray(rates) ? rates : [];
        if (!rows.length) {
            projectRatesTbody.innerHTML = `
                <tr id="user-project-rates-empty">
                    <td colspan="4" class="text-secondary text-center py-3">
                        No project-specific rates yet.
                    </td>
                </tr>
            `;
            setProjectRateControlsEnabled(editing);
            return;
        }

        projectRatesTbody.innerHTML = rows
            .map((rate) => {
                const projectId = Number(rate.project_id || 0);
                const title = escapeHtml(rate.project_title || `Project #${projectId}`);
                const customer = escapeHtml(rate.customer_name || "—");
                const amount = Number(rate.hourly_rate);
                const display = Number.isFinite(amount) ? amount.toFixed(2) : "—";
                return `
                    <tr data-project-id="${projectId}">
                        <td>${title}</td>
                        <td class="text-secondary">${customer}</td>
                        <td>${display}</td>
                        <td class="text-end">
                            <button
                                type="button"
                                class="btn btn-sm btn-outline-danger user-project-rate-delete-btn"
                                data-project-id="${projectId}"
                                ${editing ? "" : "disabled"}
                            >
                                Delete
                            </button>
                        </td>
                    </tr>
                `;
            })
            .join("");
    }

    function setEditing(enabled) {
        editing = enabled;
        for (const name of editableNames) {
            const field = getField(name);
            if (field) field.disabled = !enabled;
        }
        form.querySelectorAll('input[name="login_email"]').forEach((input) => {
            input.disabled = !enabled;
        });
        for (const checkbox of roleCheckboxes) {
            checkbox.disabled = !enabled;
        }
        setProjectRateControlsEnabled(enabled);

        editButton?.classList.toggle("d-none", enabled);
        saveButton?.classList.toggle("d-none", !enabled);
        cancelButton?.classList.toggle("d-none", !enabled);

        if (enabled) {
            getField("full_name")?.focus();
        }
        syncPasswordField();
    }

    editButton?.addEventListener("click", () => {
        hideAlert(pageAlert);
        snapshot = readSnapshot();
        if (passwordInput) passwordInput.value = "";
        setEditing(true);
    });

    cancelButton?.addEventListener("click", () => {
        hideAlert(pageAlert);
        applySnapshot(snapshot);
        setEditing(false);
    });

    loginMethodSelect?.addEventListener("change", syncPasswordField);

    projectRateSaveBtn?.addEventListener("click", async () => {
        if (!editing || !userId) return;
        hideAlert(pageAlert);

        const projectId = Number(projectRateProject?.value || 0);
        const rateRaw = (projectRateValue?.value || "").trim();
        if (!(projectId >= 1)) {
            showAlert(pageAlert, "Select a project.", "danger");
            return;
        }
        const hourlyRate = Number(rateRaw);
        if (!Number.isFinite(hourlyRate) || hourlyRate < 0) {
            showAlert(pageAlert, "Enter a valid project hourly rate.", "danger");
            return;
        }

        projectRateSaveBtn.disabled = true;
        try {
            const response = await fetch(`/api/users/${userId}/project-rates`, {
                method: "PUT",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ project_id: projectId, hourly_rate: hourlyRate }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to save project rate.", "danger");
                return;
            }
            renderProjectRates(data.rates || []);
            if (projectRateValue) projectRateValue.value = "";
            showAlert(pageAlert, data.message || "Project rate saved.", "success");
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to save project rate.", "danger");
        } finally {
            setProjectRateControlsEnabled(editing);
        }
    });

    projectRatesTbody?.addEventListener("click", async (event) => {
        const button = event.target.closest(".user-project-rate-delete-btn");
        if (!button || !editing || !userId) return;

        const projectId = Number(button.dataset.projectId || 0);
        if (!(projectId >= 1)) return;

        const confirmed = await window.showConfirm?.({
            title: "Remove project rate?",
            description: "This project will fall back to the default hourly rate.",
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) return;

        hideAlert(pageAlert);
        button.disabled = true;
        try {
            const response = await fetch(`/api/users/${userId}/project-rates/${projectId}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to remove project rate.", "danger");
                return;
            }
            renderProjectRates(data.rates || []);
            showAlert(pageAlert, data.message || "Project rate removed.", "success");
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to remove project rate.", "danger");
        } finally {
            setProjectRateControlsEnabled(editing);
        }
    });

    for (const checkbox of roleCheckboxes) {
        checkbox.addEventListener("change", async () => {
            if (!editing || !userId) return;

            const roleId = Number(checkbox.dataset.roleId || 0);
            if (!roleId) return;

            checkbox.disabled = true;
            hideAlert(pageAlert);

            try {
                if (checkbox.checked) {
                    const response = await fetch("/api/user-roles", {
                        method: "POST",
                        credentials: "same-origin",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ user_id: userId, role_id: roleId }),
                    });
                    const data = await response.json().catch(() => ({}));
                    if (!response.ok) {
                        checkbox.checked = false;
                        showAlert(pageAlert, data.error || "Failed to assign role.", "danger");
                        return;
                    }
                    const mappingId = Number(data.userRole?.id || 0);
                    if (mappingId) {
                        userRoleIds.set(roleId, mappingId);
                        checkbox.dataset.mappingId = String(mappingId);
                    }
                } else {
                    const mappingId =
                        userRoleIds.get(roleId) || Number(checkbox.dataset.mappingId || 0);
                    if (!mappingId) return;
                    const response = await fetch(`/api/user-roles/${mappingId}`, {
                        method: "DELETE",
                        credentials: "same-origin",
                    });
                    if (!response.ok && response.status !== 204) {
                        checkbox.checked = true;
                        const data = await response.json().catch(() => ({}));
                        showAlert(pageAlert, data.error || "Failed to remove role.", "danger");
                        return;
                    }
                    userRoleIds.delete(roleId);
                    checkbox.dataset.mappingId = "";
                }
            } catch (error) {
                console.error(error);
                checkbox.checked = !checkbox.checked;
                showAlert(pageAlert, "Failed to update user role.", "danger");
            } finally {
                checkbox.disabled = !editing;
            }
        });
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(pageAlert);

        const loginMethod = loginMethodSelect?.value || "otp";
        const password = passwordInput?.value || "";
        const phone = (getField("phone")?.value || "").trim();
        const personalEmail = (getField("personal_email")?.value || "").trim();
        const hourlyRateRaw = (getField("hourly_rate")?.value || "").trim();
        const payload = {
            id: userId,
            full_name: (getField("full_name")?.value || "").trim(),
            email: (getField("email")?.value || "").trim().toLowerCase(),
            phone,
            personal_email: personalEmail.toLowerCase(),
            login_method: loginMethod,
            login_email: getLoginEmailValue(),
            login_active: loginActiveInput?.checked === true,
            hourly_rate: null,
        };

        if (!payload.full_name || !payload.email) {
            showAlert(pageAlert, "Please fill in full name and professional email.", "danger");
            return;
        }

        if (!payload.email.endsWith("@hammerbyte.co.in")) {
            showAlert(pageAlert, "Professional email must be @hammerbyte.co.in.", "danger");
            return;
        }

        if (!personalEmail) {
            showAlert(pageAlert, "Personal email is required.", "danger");
            return;
        }

        if (!phone) {
            showAlert(pageAlert, "Phone is required.", "danger");
            return;
        }

        if (!/^\+?[0-9]{10,13}$/.test(phone)) {
            showAlert(pageAlert, "Enter a valid phone number.", "danger");
            return;
        }

        if (hourlyRateRaw !== "") {
            const hourlyRate = Number(hourlyRateRaw);
            if (!Number.isFinite(hourlyRate) || hourlyRate < 0) {
                showAlert(pageAlert, "Enter a valid hourly rate.", "danger");
                return;
            }
            payload.hourly_rate = hourlyRate;
        }

        if (password) {
            if ((loginMethod === "password" || loginMethod === "both") && password.length < 8) {
                showAlert(pageAlert, "Password must be at least 8 characters.", "danger");
                return;
            }
            payload.password = password;
        }

        if (saveButton) saveButton.disabled = true;

        try {
            const response = await fetch("/api/users", {
                method: "PATCH",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to update user.", "danger");
                return;
            }

            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to update user.", "danger");
        } finally {
            if (saveButton) saveButton.disabled = false;
        }
    });

    function escapeHtml(value) {
        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;");
    }

    function showNotificationAlert(message, type) {
        if (!notificationPrefsAlert) return;
        notificationPrefsAlert.textContent = message;
        notificationPrefsAlert.className = `alert alert-${type}`;
        notificationPrefsAlert.classList.remove("d-none");
    }

    function hideNotificationAlert() {
        notificationPrefsAlert?.classList.add("d-none");
        if (notificationPrefsAlert) notificationPrefsAlert.textContent = "";
    }

    function syncEmailDropdownLabel(dropdown) {
        if (!dropdown) return;
        const label = dropdown.querySelector(".notification-email-label");
        const pro = dropdown.querySelector(".notification-use-professional");
        const personal = dropdown.querySelector(".notification-use-personal");
        const parts = [];
        if (pro?.checked) parts.push("Professional");
        if (personal?.checked) parts.push("Personal");
        if (label) label.textContent = parts.length ? parts.join(", ") : "None";
    }

    function renderNotificationPrefs(payload) {
        if (!notificationCategoryTabs || !notificationCategoryPanes) return;

        const categories = payload.categories || [];
        const preferences = payload.preferences || [];
        const emails = payload.emails || {
            professional: notificationsPane?.dataset.professionalEmail || "",
            personal: notificationsPane?.dataset.personalEmail || "",
        };
        const professionalEmail = String(emails.professional || "").trim();
        const personalEmail = String(emails.personal || "").trim();

        notificationCategoryTabs.innerHTML = "";
        notificationCategoryPanes.innerHTML = "";

        categories.forEach((category, index) => {
            const categoryId = category.id;
            const tabId = `user-notification-cat-${categoryId}-tab`;
            const paneId = `user-notification-cat-${categoryId}-pane`;
            const isActive = index === 0;

            const tabItem = document.createElement("li");
            tabItem.className = "nav-item";
            tabItem.setAttribute("role", "presentation");
            tabItem.innerHTML = `
                <button
                    class="nav-link${isActive ? " active" : ""}"
                    id="${tabId}"
                    data-bs-toggle="tab"
                    data-bs-target="#${paneId}"
                    type="button"
                    role="tab"
                    aria-controls="${paneId}"
                    aria-selected="${isActive ? "true" : "false"}"
                >${escapeHtml(category.label)}</button>
            `;
            notificationCategoryTabs.appendChild(tabItem);

            const events = preferences.filter((pref) => pref.category === categoryId);
            const rowsHtml = events
                .map((pref) => {
                    const enabledChecked = pref.enabled ? "checked" : "";
                    const proChecked = pref.use_professional ? "checked" : "";
                    const personalChecked = pref.use_personal ? "checked" : "";
                    const proDisabled = professionalEmail ? "" : "disabled";
                    const personalDisabled = personalEmail ? "" : "disabled";
                    const proLabel = professionalEmail
                        ? `Professional (${professionalEmail})`
                        : "Professional (not set)";
                    const personalLabel = personalEmail
                        ? `Personal (${personalEmail})`
                        : "Personal (not set)";
                    return `
                        <div
                            class="d-flex flex-wrap align-items-center gap-3 py-2 border-bottom notification-pref-row"
                            data-event-key="${escapeHtml(pref.event_key)}"
                        >
                            <div class="flex-grow-1">
                                <div class="fw-medium">${escapeHtml(pref.label)}</div>
                                <div class="text-secondary small">${escapeHtml(pref.event_key)}</div>
                            </div>
                            <div class="form-check mb-0">
                                <input
                                    class="form-check-input notification-enabled"
                                    type="checkbox"
                                    id="notif-enabled-${escapeHtml(pref.event_key)}"
                                    ${enabledChecked}
                                />
                                <label class="form-check-label" for="notif-enabled-${escapeHtml(pref.event_key)}">
                                    Enabled
                                </label>
                            </div>
                            <div class="dropdown notification-email-dropdown">
                                <button
                                    class="btn btn-sm btn-outline-secondary dropdown-toggle"
                                    type="button"
                                    data-bs-toggle="dropdown"
                                    data-bs-auto-close="outside"
                                    aria-expanded="false"
                                >
                                    Emails: <span class="notification-email-label">…</span>
                                </button>
                                <div class="dropdown-menu p-2" style="min-width: 16rem;">
                                    <div class="form-check">
                                        <input
                                            class="form-check-input notification-use-professional"
                                            type="checkbox"
                                            ${proChecked}
                                            ${proDisabled}
                                        />
                                        <label class="form-check-label small">${escapeHtml(proLabel)}</label>
                                    </div>
                                    <div class="form-check mt-1">
                                        <input
                                            class="form-check-input notification-use-personal"
                                            type="checkbox"
                                            ${personalChecked}
                                            ${personalDisabled}
                                        />
                                        <label class="form-check-label small">${escapeHtml(personalLabel)}</label>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                })
                .join("");

            const pane = document.createElement("div");
            pane.className = `tab-pane fade${isActive ? " show active" : ""}`;
            pane.id = paneId;
            pane.setAttribute("role", "tabpanel");
            pane.setAttribute("aria-labelledby", tabId);
            pane.innerHTML =
                rowsHtml ||
                `<div class="text-secondary small py-2">No notifications in this category.</div>`;
            notificationCategoryPanes.appendChild(pane);
        });

        notificationCategoryPanes
            .querySelectorAll(".notification-email-dropdown")
            .forEach((dropdown) => {
                syncEmailDropdownLabel(dropdown);
                dropdown
                    .querySelectorAll(
                        ".notification-use-professional, .notification-use-personal",
                    )
                    .forEach((input) => {
                        input.addEventListener("change", () => syncEmailDropdownLabel(dropdown));
                    });
            });
    }

    async function loadNotificationPrefs() {
        if (!userId || isLoadingNotificationPrefs) return;
        isLoadingNotificationPrefs = true;
        hideNotificationAlert();
        notificationPrefsLoading?.classList.remove("d-none");
        notificationPrefsBody?.classList.add("d-none");

        try {
            const response = await fetch(`/api/users/${userId}/notification-preferences`, {
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showNotificationAlert(
                    data.error || "Failed to load notification preferences.",
                    "danger",
                );
                return;
            }
            renderNotificationPrefs(data);
            notificationPrefsLoaded = true;
            notificationPrefsLoading?.classList.add("d-none");
            notificationPrefsBody?.classList.remove("d-none");
        } catch (error) {
            console.error(error);
            showNotificationAlert("Failed to load notification preferences.", "danger");
        } finally {
            isLoadingNotificationPrefs = false;
        }
    }

    function collectNotificationPrefs() {
        const rows = [
            ...(notificationCategoryPanes?.querySelectorAll(".notification-pref-row") || []),
        ];
        return rows.map((row) => ({
            event_key: row.dataset.eventKey,
            enabled: !!row.querySelector(".notification-enabled")?.checked,
            use_professional: !!row.querySelector(".notification-use-professional")?.checked,
            use_personal: !!row.querySelector(".notification-use-personal")?.checked,
        }));
    }

    saveNotificationPrefsBtn?.addEventListener("click", async () => {
        if (!userId) return;
        hideNotificationAlert();
        const preferences = collectNotificationPrefs();
        for (const pref of preferences) {
            if (pref.enabled && !pref.use_professional && !pref.use_personal) {
                showNotificationAlert(
                    `Select at least one email for ${pref.event_key}, or turn it off.`,
                    "danger",
                );
                return;
            }
        }

        saveNotificationPrefsBtn.disabled = true;
        try {
            const response = await fetch(`/api/users/${userId}/notification-preferences`, {
                method: "PUT",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ preferences }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showNotificationAlert(
                    data.error || "Failed to save notification preferences.",
                    "danger",
                );
                return;
            }
            showNotificationAlert("Notification preferences saved.", "success");
        } catch (error) {
            console.error(error);
            showNotificationAlert("Failed to save notification preferences.", "danger");
        } finally {
            saveNotificationPrefsBtn.disabled = false;
        }
    });

    function syncActionsForTab(paneId) {
        const hideUserEdit =
            paneId === "user-contracts-pane" ||
            paneId === "user-notifications-pane" ||
            paneId === "user-smtp-pane";
        if (hideUserEdit && editing) {
            applySnapshot(snapshot);
            setEditing(false);
        }
        editButton?.classList.toggle("d-none", hideUserEdit || editing);
        saveButton?.classList.toggle("d-none", hideUserEdit || !editing);
        cancelButton?.classList.toggle("d-none", hideUserEdit || !editing);
        detailActions?.classList.toggle("user-detail-actions-contracts", hideUserEdit);

        if (paneId === "user-notifications-pane" && !notificationPrefsLoaded) {
            loadNotificationPrefs();
        }
    }

    document
        .getElementById("user-detail-tabs")
        ?.querySelectorAll('[data-bs-toggle="tab"]')
        .forEach((tabButton) => {
            tabButton.addEventListener("shown.bs.tab", (event) => {
                const target = event.target?.getAttribute("data-bs-target") || "";
                syncActionsForTab(target.replace(/^#/, ""));
            });
        });

    syncPasswordField();
    setEditing(false);
    if (contractsPane?.classList.contains("active")) {
        syncActionsForTab("user-contracts-pane");
    } else if (notificationsPane?.classList.contains("active")) {
        syncActionsForTab("user-notifications-pane");
    }
})();
