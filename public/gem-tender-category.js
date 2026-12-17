(() => {
    const page = window.__GEM_TENDER_CATEGORY_PAGE__ || {};
    const categoryId = Number(page.category?.id || 0);

    const state = {
        category: page.category || null,
        phrases: page.phrases || [],
        allPhrases: page.allPhrases || [],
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

    const phraseInput = document.getElementById("gem-category-phrase-input");
    const phraseSuggestions = document.getElementById("gem-category-phrase-suggestions");
    const phraseAddButton = document.getElementById("gem-category-phrase-add-btn");
    const phrasesList = document.getElementById("gem-category-phrases-list");
    const phrasesEmpty = document.getElementById("gem-category-phrases-empty");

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

    function renderPhraseSuggestions() {
        if (!phraseSuggestions) return;
        const linked = new Set(state.phrases.map((row) => Number(row.id)));
        phraseSuggestions.innerHTML = state.allPhrases
            .filter((row) => !linked.has(Number(row.id)))
            .map((row) => `<option value="${escapeHtml(row.phrase)}"></option>`)
            .join("");
    }

    function renderPhrases() {
        phrasesEmpty?.classList.toggle("d-none", state.phrases.length > 0);
        if (!phrasesList) return;
        phrasesList.innerHTML = state.phrases
            .map(
                (row) => `
                <li class="list-group-item d-flex justify-content-between align-items-center gap-2 px-0" data-id="${row.id}">
                    <span class="text-break">${escapeHtml(row.phrase)}</span>
                    <button type="button" class="btn btn-sm btn-outline-danger gem-category-phrase-unlink">Remove</button>
                </li>`,
            )
            .join("");
        renderPhraseSuggestions();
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
    renderPhrases();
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
            description: `Delete category "${state.category?.name || ""}"? Linked phrase mappings for this category are removed.`,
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

    phraseAddButton?.addEventListener("click", async () => {
        const phrase = String(phraseInput?.value || "").trim();
        if (!phrase) {
            showAlert(alertElement, "Enter a phrase to link.");
            return;
        }
        phraseAddButton.disabled = true;
        try {
            const existing = state.allPhrases.find(
                (row) => String(row.phrase).toLowerCase() === phrase.toLowerCase(),
            );
            const body = existing ? { phrase_id: Number(existing.id) } : { phrase };
            const { ok, data } = await apiRequest(
                `/api/gem-tender-categories/${categoryId}/phrases`,
                "POST",
                body,
            );
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to link phrase.");
                return;
            }
            state.phrases = data.phrases || [];
            if (!existing && phrase) {
                const linked = state.phrases.find(
                    (row) => String(row.phrase).toLowerCase() === phrase.toLowerCase(),
                );
                if (linked) state.allPhrases = [...state.allPhrases, linked];
            }
            if (phraseInput) phraseInput.value = "";
            renderPhrases();
            showAlert(alertElement, "Phrase linked.", "success");
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to link phrase.");
        } finally {
            phraseAddButton.disabled = false;
        }
    });

    phrasesList?.addEventListener("click", async (event) => {
        const button = event.target.closest(".gem-category-phrase-unlink");
        if (!button) return;
        const item = event.target.closest("[data-id]");
        const phraseId = Number(item?.dataset.id);
        if (!(phraseId >= 1)) return;
        button.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                `/api/gem-tender-categories/${categoryId}/phrases/${phraseId}`,
                "DELETE",
            );
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to unlink phrase.");
                return;
            }
            state.phrases = data.phrases || [];
            renderPhrases();
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to unlink phrase.");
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
