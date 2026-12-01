(() => {
    const form = document.getElementById("user-form");
    const formAlert = document.getElementById("user-form-alert");
    const pageAlert = document.getElementById("users-alert");
    const modalLabel = document.getElementById("user-modal-label");
    const openAddButton = document.getElementById("open-add-user-btn");
    const tableBody = document.getElementById("users-tbody");
    const loginMethodSelect = document.getElementById("user-login-method");
    const passwordWrap = document.getElementById("user-password-wrap");
    const passwordInput = document.getElementById("user-password");
    const passwordHelp = document.getElementById("user-password-help");
    const passwordToggleButton = document.getElementById("user-password-toggle-btn");
    const passwordEyeOpen = document.getElementById("user-password-eye-open");
    const passwordEyeClosed = document.getElementById("user-password-eye-closed");

    if (!form || !tableBody) {
        return;
    }

    const idInput = form.elements.namedItem("id");
    const fullNameInput = form.elements.namedItem("full_name");
    const emailInput = form.elements.namedItem("email");
    const phoneInput = form.elements.namedItem("phone");
    const personalEmailInput = form.elements.namedItem("personal_email");
    const hourlyRateInput = form.elements.namedItem("hourly_rate");

    function resetPasswordVisibility() {
        if (!passwordInput) return;
        passwordInput.type = "password";
        passwordEyeOpen?.classList.remove("d-none");
        passwordEyeClosed?.classList.add("d-none");
        if (passwordToggleButton) {
            passwordToggleButton.title = "Show password";
            passwordToggleButton.setAttribute("aria-label", "Show password");
            passwordToggleButton.setAttribute("aria-pressed", "false");
        }
    }

    function syncPasswordField() {
        const method = loginMethodSelect?.value || "otp";
        const needsPassword = method === "password" || method === "both";
        passwordWrap?.classList.toggle("d-none", method === "otp");
        if (passwordInput) {
            passwordInput.required = needsPassword;
            if (method === "otp") {
                passwordInput.value = "";
                resetPasswordVisibility();
            }
        }
        if (passwordHelp) {
            passwordHelp.textContent = "Required for password or OTP-or-password login.";
        }
    }

    function setLoginEmailValue(value) {
        const loginEmail = value === "personal" ? "personal" : "professional";
        const professionalRadio = form.querySelector('input[name="login_email"][value="professional"]');
        const personalRadio = form.querySelector('input[name="login_email"][value="personal"]');
        if (professionalRadio) professionalRadio.checked = loginEmail === "professional";
        if (personalRadio) personalRadio.checked = loginEmail === "personal";
    }

    function getLoginEmailValue() {
        const selected = form.querySelector('input[name="login_email"]:checked');
        return selected?.value === "personal" ? "personal" : "professional";
    }

    function resetForm() {
        form.reset();
        idInput.value = "";
        if (loginMethodSelect) loginMethodSelect.value = "otp";
        setLoginEmailValue("professional");
        hideAlert(formAlert);
        resetPasswordVisibility();
        syncPasswordField();
    }

    function openAddModal() {
        resetForm();
        modalLabel.textContent = "Add user";
    }

    openAddButton?.addEventListener("click", openAddModal);
    loginMethodSelect?.addEventListener("change", syncPasswordField);

    passwordToggleButton?.addEventListener("click", () => {
        if (!passwordInput) return;
        const showing = passwordInput.type === "text";
        passwordInput.type = showing ? "password" : "text";
        passwordEyeOpen?.classList.toggle("d-none", !showing);
        passwordEyeClosed?.classList.toggle("d-none", showing);
        passwordToggleButton.title = showing ? "Show password" : "Hide password";
        passwordToggleButton.setAttribute("aria-label", showing ? "Show password" : "Hide password");
        passwordToggleButton.setAttribute("aria-pressed", showing ? "false" : "true");
    });

    tableBody.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".user-delete-btn")) {
            const confirmed = await showConfirm({
                title: "Delete user?",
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
                const response = await fetch(`/api/users/${row.dataset.id}`, {
                    method: "DELETE",
                    credentials: "same-origin",
                });

                if (!response.ok && response.status !== 204) {
                    const data = await response.json().catch(() => ({}));
                    showAlert(pageAlert, data.error || "Failed to delete user.", "danger");
                    return;
                }

                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(pageAlert, "Failed to delete user.", "danger");
            }
        }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(formAlert);

        const loginMethod = loginMethodSelect?.value || "otp";
        const password = passwordInput?.value || "";
        const phone = (phoneInput?.value || "").trim();
        const personalEmail = (personalEmailInput?.value || "").trim();
        const hourlyRateRaw = (hourlyRateInput?.value || "").trim();
        const payload = {
            full_name: fullNameInput.value.trim(),
            email: emailInput.value.trim().toLowerCase(),
            phone,
            personal_email: personalEmail.toLowerCase(),
            login_method: loginMethod,
            login_email: getLoginEmailValue(),
            hourly_rate: null,
        };

        if (!payload.full_name || !payload.email) {
            showAlert(formAlert, "Please fill in full name and professional email.", "danger");
            return;
        }

        if (!payload.email.endsWith("@hammerbyte.co.in")) {
            showAlert(formAlert, "Professional email must be @hammerbyte.co.in.", "danger");
            return;
        }

        if (!personalEmail) {
            showAlert(formAlert, "Personal email is required.", "danger");
            return;
        }

        if (!phone) {
            showAlert(formAlert, "Phone is required.", "danger");
            return;
        }

        if (!/^\+?[0-9]{10,13}$/.test(phone)) {
            showAlert(formAlert, "Enter a valid phone number.", "danger");
            return;
        }

        if (hourlyRateRaw !== "") {
            const hourlyRate = Number(hourlyRateRaw);
            if (!Number.isFinite(hourlyRate) || hourlyRate < 0) {
                showAlert(formAlert, "Enter a valid hourly rate.", "danger");
                return;
            }
            payload.hourly_rate = hourlyRate;
        }

        if ((loginMethod === "password" || loginMethod === "both") && password.length < 8) {
            showAlert(formAlert, "Password must be at least 8 characters.", "danger");
            return;
        }

        if (password) {
            payload.password = password;
        }

        const submitButton = document.getElementById("user-submit-btn");
        if (submitButton) submitButton.disabled = true;

        try {
            const response = await fetch("/api/users", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(formAlert, data.error || "Failed to save user.", "danger");
                return;
            }

            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(formAlert, "Failed to save user.", "danger");
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });

    syncPasswordField();

    const sortableHeaders = Array.from(
        document.querySelectorAll("#users-table thead th.users-sortable"),
    );
    let sortState = { key: "loginActive", direction: "desc" };

    function sortValue(row, key) {
        if (key === "loginActive") {
            return Number(row.dataset.loginActive || 0);
        }
        if (key === "hourlyRate") {
            const rate = row.dataset.hourlyRate;
            return rate === "" || rate == null ? Number.NEGATIVE_INFINITY : Number(rate);
        }
        if (key === "lastLogin") {
            return String(row.dataset.lastLogin || "");
        }
        return String(row.dataset[key] || "").toLowerCase();
    }

    function compareRows(left, right, key, direction) {
        const leftValue = sortValue(left, key);
        const rightValue = sortValue(right, key);
        let result = 0;
        if (typeof leftValue === "number" && typeof rightValue === "number") {
            result = leftValue - rightValue;
        } else {
            result = String(leftValue).localeCompare(String(rightValue), undefined, {
                numeric: true,
                sensitivity: "base",
            });
        }
        return direction === "asc" ? result : -result;
    }

    function applySort() {
        if (!tableBody || !sortState.key) return;
        const rows = Array.from(tableBody.querySelectorAll("tr[data-id]"));
        rows.sort((left, right) => compareRows(left, right, sortState.key, sortState.direction));
        for (const row of rows) {
            tableBody.appendChild(row);
        }
        for (const header of sortableHeaders) {
            if (header.dataset.sortKey === sortState.key) {
                header.setAttribute(
                    "aria-sort",
                    sortState.direction === "asc" ? "ascending" : "descending",
                );
            } else {
                header.setAttribute("aria-sort", "none");
            }
        }
    }

    for (const header of sortableHeaders) {
        header.addEventListener("click", () => {
            const key = header.dataset.sortKey;
            if (!key) return;
            if (sortState.key === key) {
                sortState.direction = sortState.direction === "asc" ? "desc" : "asc";
            } else {
                sortState = {
                    key,
                    direction:
                        key === "hourlyRate" || key === "loginActive" || key === "lastLogin"
                            ? "desc"
                            : "asc",
                };
            }
            applySort();
        });
    }

    bindClientSearch({
        input: "#users-search",
        rows: "#users-table tbody tr",
        emptyElement: "#users-empty",
        tableWrap: "#users-table-wrap",
    });
})();
