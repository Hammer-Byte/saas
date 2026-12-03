(() => {
    const FILTERS_STORAGE_KEY = "users-filters-v1";
    const pageElement = document.getElementById("users-page");
    const form = document.getElementById("user-form");
    const formAlert = document.getElementById("user-form-alert");
    const pageAlert = document.getElementById("users-alert");
    const modalLabel = document.getElementById("user-modal-label");
    const openAddButton = document.getElementById("open-add-user-btn");
    const usersGrid = document.getElementById("users-grid");
    const emptyState = document.getElementById("users-empty");
    const filterStatus = document.getElementById("users-filter-status");
    const searchInput = document.getElementById("users-search");
    const statusFilter = document.getElementById("users-filter-login-status");
    const methodFilter = document.getElementById("users-filter-method");
    const clearFiltersButton = document.getElementById("users-clear-filters-btn");
    const loginMethodSelect = document.getElementById("user-login-method");
    const passwordWrap = document.getElementById("user-password-wrap");
    const passwordInput = document.getElementById("user-password");
    const passwordHelp = document.getElementById("user-password-help");
    const passwordToggleButton = document.getElementById("user-password-toggle-btn");
    const passwordEyeOpen = document.getElementById("user-password-eye-open");
    const passwordEyeClosed = document.getElementById("user-password-eye-closed");

    if (!form || !pageElement) {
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

    function readStoredFilters() {
        try {
            const raw = window.localStorage.getItem(FILTERS_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === "object" ? parsed : null;
        } catch (error) {
            return null;
        }
    }

    function writeStoredFilters(filters) {
        try {
            window.localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters));
        } catch (error) {
            console.error(error);
        }
    }

    function collectFilters() {
        return {
            search: searchInput?.value || "",
            status: statusFilter?.value || "active",
            method: methodFilter?.value || "",
        };
    }

    function restoreFilters() {
        const filters = readStoredFilters();
        if (searchInput && typeof filters?.search === "string") {
            searchInput.value = filters.search;
        }
        if (statusFilter) {
            const status = filters?.status;
            statusFilter.value =
                status === "blocked" || status === "all" || status === "active" ? status : "active";
        }
        if (methodFilter && typeof filters?.method === "string") {
            methodFilter.value = filters.method;
        }
        if (!filters && statusFilter) {
            statusFilter.value = "active";
        }
    }

    function allUserItems() {
        return Array.from(document.querySelectorAll(".user-item"));
    }

    function matchesFilters(item) {
        const query = (searchInput?.value || "").trim().toLowerCase();
        const statusValue = (statusFilter?.value || "active").trim();
        const methodValue = (methodFilter?.value || "").trim();

        const haystack = [
            item.dataset.fullName || "",
            item.dataset.email || "",
            item.dataset.personalEmail || "",
            item.dataset.phone || "",
        ]
            .join(" ")
            .toLowerCase();
        if (query && !haystack.includes(query)) return false;

        const loginActive = (item.dataset.loginActive || "0") === "1";
        if (statusValue === "active" && !loginActive) return false;
        if (statusValue === "blocked" && loginActive) return false;

        if (methodValue && (item.dataset.loginMethod || "") !== methodValue) return false;

        return true;
    }

    function applyFilters() {
        const items = allUserItems();
        let visible = 0;
        for (const item of items) {
            const show = matchesFilters(item);
            item.classList.toggle("d-none", !show);
            if (show) visible += 1;
        }
        const total = items.length;
        emptyState?.classList.toggle("d-none", total === 0 ? false : visible > 0);
        usersGrid?.classList.toggle("d-none", total === 0 || visible === 0);
        if (filterStatus) {
            filterStatus.textContent = total ? `Showing ${visible} of ${total} users` : "";
        }
        writeStoredFilters(collectFilters());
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

    pageElement.addEventListener("click", async (event) => {
        const deleteButton = event.target.closest(".user-delete-btn");
        if (!deleteButton) return;
        event.preventDefault();
        event.stopPropagation();

        const userId = deleteButton.dataset.userId || deleteButton.closest(".user-item")?.dataset.id;
        if (!userId) return;

        const confirmed = await window.showConfirm?.({
            title: "Delete user?",
            description: "This cannot be undone.",
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) return;

        hideAlert(pageAlert);
        try {
            const response = await fetch(`/api/users/${userId}`, {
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

    searchInput?.addEventListener("input", applyFilters);
    statusFilter?.addEventListener("change", applyFilters);
    methodFilter?.addEventListener("change", applyFilters);
    clearFiltersButton?.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        if (statusFilter) statusFilter.value = "active";
        if (methodFilter) methodFilter.value = "";
        applyFilters();
    });

    syncPasswordField();
    restoreFilters();
    applyFilters();
})();
