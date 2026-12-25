(() => {
    const page = window.__GEM_TENDER_CATEGORY_PAGE__ || {};
    const categoryId = Number(page.category?.id || 0);

    const state = {
        category: page.category || null,
        keywords: page.keywords || [],
        vendors: page.vendors || [],
    };

    const alertElement = document.getElementById("gem-category-alert");
    const form = document.getElementById("gem-category-form");
    const nameInput = document.getElementById("gem-category-name");
    const activeInput = document.getElementById("gem-category-active");
    const qtyApplicableInput = document.getElementById("gem-category-qty-applicable");
    const qtyMinInput = document.getElementById("gem-category-qty-min");
    const qtyMaxInput = document.getElementById("gem-category-qty-max");
    const qtyMinWrap = document.getElementById("gem-category-qty-min-wrap");
    const qtyMaxWrap = document.getElementById("gem-category-qty-max-wrap");
    const saveButton = document.getElementById("gem-category-save-btn");
    const deleteButton = document.getElementById("gem-category-delete-btn");

    const keywordInput = document.getElementById("gem-category-keyword-input");
    const keywordAddButton = document.getElementById("gem-category-keyword-add-btn");
    const keywordsList = document.getElementById("gem-category-keywords-list");
    const keywordsEmpty = document.getElementById("gem-category-keywords-empty");
    const keywordsCount = document.getElementById("gem-category-keywords-count");

    const vendorsList = document.getElementById("gem-category-vendors-list");
    const vendorsEmpty = document.getElementById("gem-category-vendors-empty");
    const vendorsSearch = document.getElementById("gem-category-vendors-search");
    const vendorsSaveButton = document.getElementById("gem-category-vendors-save-btn");

    const escapeHtml = (value) => window.escapeHtml(value);

    async function apiRequest(url, method = "GET", body = undefined) {
        const response = await fetch(url, {
            method,
            credentials: "same-origin",
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok || response.status === 204, data };
    }

    function selectedKind() {
        const checked = document.querySelector('input[name="gem-category-kind"]:checked');
        return checked?.value === "service" ? "service" : "product";
    }

    function syncQuantityFields() {
        const on = !!qtyApplicableInput?.checked;
        qtyMinWrap?.classList.toggle("d-none", !on);
        qtyMaxWrap?.classList.toggle("d-none", !on);
        if (qtyMinInput) qtyMinInput.required = on;
        if (qtyMaxInput) qtyMaxInput.required = on;
    }

    function renderKeywords() {
        keywordsEmpty?.classList.toggle("d-none", state.keywords.length > 0);
        if (keywordsCount) {
            keywordsCount.textContent = state.keywords.length ? `${state.keywords.length} keywords` : "";
        }
        if (!keywordsList) return;
        keywordsList.innerHTML = state.keywords
            .map(
                (keyword) => `
                <span class="badge text-bg-secondary fw-normal d-inline-flex align-items-center gap-2 py-2" data-keyword="${escapeHtml(keyword)}">
                    ${escapeHtml(keyword)}
                    <button type="button" class="btn-close btn-close-white gem-category-keyword-remove" aria-label="Remove ${escapeHtml(keyword)}"></button>
                </span>`,
            )
            .join("");
    }

    function assignedVendorIds() {
        return new Set((state.category?.vendor_ids || []).map(Number).filter((id) => id >= 1));
    }

    function renderVendors() {
        const query = String(vendorsSearch?.value || "")
            .trim()
            .toLowerCase();
        const assigned = assignedVendorIds();
        const rows = state.vendors.filter((vendor) => {
            const isActive =
                vendor.active === undefined || vendor.active === null ? true : !!vendor.active;
            if (!isActive && !assigned.has(Number(vendor.id))) return false;
            if (!query) return true;
            return String(vendor.name || "")
                .toLowerCase()
                .includes(query);
        });
        vendorsEmpty?.classList.toggle("d-none", state.vendors.length > 0);
        if (!vendorsList) return;
        vendorsList.innerHTML = rows
            .map((vendor) => {
                const checked = assigned.has(Number(vendor.id)) ? "checked" : "";
                const isActive =
                    vendor.active === undefined || vendor.active === null ? true : !!vendor.active;
                return `
                <div class="col">
                    <div class="form-check">
                        <input
                            class="form-check-input gem-category-vendor-option"
                            type="checkbox"
                            value="${vendor.id}"
                            id="gem-category-vendor-${vendor.id}"
                            ${checked}
                        />
                        <label class="form-check-label" for="gem-category-vendor-${vendor.id}">
                            ${escapeHtml(vendor.name || "")}${isActive ? "" : " (inactive)"}
                        </label>
                    </div>
                </div>`;
            })
            .join("");
    }

    qtyApplicableInput?.addEventListener("change", syncQuantityFields);
    syncQuantityFields();
    renderKeywords();
    renderVendors();

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        alertElement?.classList.add("d-none");
        const name = String(nameInput?.value || "").trim();
        if (!name) {
            showAlert(alertElement, "Category name is required.");
            return;
        }
        const quantity_applicable = !!qtyApplicableInput?.checked;
        const payload = {
            name,
            kind: selectedKind(),
            active: !!activeInput?.checked,
            quantity_applicable,
            quantity_min: quantity_applicable ? Number(qtyMinInput?.value) : null,
            quantity_max: quantity_applicable ? Number(qtyMaxInput?.value) : null,
        };
        if (saveButton) saveButton.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                `/api/gem-tender-categories/${categoryId}`,
                "PATCH",
                payload,
            );
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to save category.");
                return;
            }
            state.category = { ...state.category, ...(data.category || {}) };
            showAlert(alertElement, "Category saved.", "success");
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to save category.");
        } finally {
            if (saveButton) saveButton.disabled = false;
        }
    });

    deleteButton?.addEventListener("click", async () => {
        const confirmed = await showConfirm({
            title: "Delete category",
            description: `Delete category "${state.category?.name || ""}"? Its keywords are removed too.`,
            choices: [
                { label: "Cancel", value: false, variant: "outline-secondary" },
                { label: "Delete", value: true, variant: "danger" },
            ],
        });
        if (!confirmed) return;
        deleteButton.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                `/api/gem-tender-categories/${categoryId}`,
                "DELETE",
            );
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to delete category.");
                deleteButton.disabled = false;
                return;
            }
            window.location.href = "/app/gem-categories?tab=categories";
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to delete category.");
            deleteButton.disabled = false;
        }
    });

    async function addKeywords() {
        const keywords = String(keywordInput?.value || "").trim();
        if (!keywords) {
            showAlert(alertElement, "Enter at least one keyword.");
            return;
        }
        keywordAddButton.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                `/api/gem-tender-categories/${categoryId}/keywords`,
                "POST",
                { keywords },
            );
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to add keywords.");
                return;
            }
            state.keywords = data.keywords || [];
            keywordInput.value = "";
            renderKeywords();
            showAlert(alertElement, "Keywords added.", "success");
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to add keywords.");
        } finally {
            keywordAddButton.disabled = false;
        }
    }

    keywordAddButton?.addEventListener("click", addKeywords);
    keywordInput?.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        addKeywords();
    });

    keywordsList?.addEventListener("click", async (event) => {
        const button = event.target.closest(".gem-category-keyword-remove");
        if (!button) return;
        const keyword = button.closest("[data-keyword]")?.dataset.keyword;
        if (!keyword) return;
        button.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                `/api/gem-tender-categories/${categoryId}/keywords/${encodeURIComponent(keyword)}`,
                "DELETE",
            );
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to remove keyword.");
                return;
            }
            state.keywords = data.keywords || [];
            renderKeywords();
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to remove keyword.");
        } finally {
            button.disabled = false;
        }
    });

    vendorsSearch?.addEventListener("input", () => renderVendors());

    vendorsSaveButton?.addEventListener("click", async () => {
        const vendorIds = [...document.querySelectorAll(".gem-category-vendor-option:checked")]
            .map((input) => Number(input.value))
            .filter((id) => id >= 1);
        vendorsSaveButton.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                `/api/gem-vendors/by-category/${categoryId}`,
                "PATCH",
                { vendor_ids: vendorIds },
            );
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to save vendors.");
                return;
            }
            state.category = {
                ...state.category,
                vendor_ids: vendorIds,
            };
            showAlert(alertElement, "Vendors saved.", "success");
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to save vendors.");
        } finally {
            vendorsSaveButton.disabled = false;
        }
    });
})();
