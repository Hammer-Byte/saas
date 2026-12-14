(() => {
    const page = window.__GEM_CATEGORIES_PAGE__ || {};

    const state = {
        tenderCategories: page.tenderCategories || [],
        vendors: page.vendors || [],
        phrases: page.inScopePhrases || [],
    };

    const alertElement = document.getElementById("gem-scanner-alert");
    const scannerScanButton = document.getElementById("gem-scanner-scan-btn");
    const scannerTabs = document.getElementById("gem-scanner-tabs");
    const scanDateModalElement = document.getElementById("gem-scan-date-modal");
    const scanDateForm = document.getElementById("gem-scan-date-form");
    const scanDateFormAlert = document.getElementById("gem-scan-date-form-alert");
    const scanDateStart = document.getElementById("gem-scan-date-start");
    const scanDateEnd = document.getElementById("gem-scan-date-end");
    const scanDateSubmitButton = document.getElementById("gem-scan-date-submit-btn");

    const tenderCategoriesList = document.getElementById("gem-tender-categories-list");
    const tenderCategoriesEmpty = document.getElementById("gem-tender-categories-empty");
    const tenderCategoriesTableWrap = document.getElementById("gem-tender-categories-table-wrap");
    const tenderCategoryAddButton = document.getElementById("gem-tender-category-add-btn");

    const phrasesGrid = document.getElementById("gem-phrases-grid");
    const phrasesSearch = document.getElementById("gem-phrases-search");
    const phrasesSearchClear = document.getElementById("gem-phrases-search-clear");
    const phrasesCount = document.getElementById("gem-phrases-count");
    const phrasesNoMatch = document.getElementById("gem-phrases-no-match");
    const phrasesMoreWrap = document.getElementById("gem-phrases-more-wrap");
    const phrasesMoreButton = document.getElementById("gem-phrases-more-btn");
    const PHRASES_PAGE_SIZE = 300;
    let phrasesVisibleLimit = PHRASES_PAGE_SIZE;
    const phrasesEmpty = document.getElementById("gem-phrases-empty");
    const phrasesTableWrap = document.getElementById("gem-phrases-table-wrap");
    const phraseAddButton = document.getElementById("gem-phrase-add-btn");
    const phraseModalElement = document.getElementById("gem-phrase-modal");
    const phraseForm = document.getElementById("gem-phrase-form");
    const phraseFormAlert = document.getElementById("gem-phrase-form-alert");
    const phraseIdInput = document.getElementById("gem-phrase-id");
    const phraseInput = document.getElementById("gem-phrase-input");
    const phraseSubmitButton = document.getElementById("gem-phrase-submit-btn");

    const tenderCategoryModalElement = document.getElementById("gem-tender-category-modal");
    const tenderCategoryForm = document.getElementById("gem-tender-category-form");
    const tenderCategoryFormAlert = document.getElementById("gem-tender-category-form-alert");
    const tenderCategoryIdInput = document.getElementById("gem-tender-category-id");
    const tenderCategoryNameInput = document.getElementById("gem-tender-category-name");
    const tenderCategorySubmitButton = document.getElementById("gem-tender-category-submit-btn");

    const editIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true"><path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-10 10a.5.5 0 0 1-.168.11l-5 2a.5.5 0 0 1-.65-.65l2-5a.5.5 0 0 1 .11-.168zM11.207 2.5 13.5 4.793 14.793 3.5 12.5 1.207zm1.586 3L10.5 3.207 4 9.707V10h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.293zm-9.761 5.175-.106.106-1.528 3.821 3.821-1.528.106-.106A.5.5 0 0 1 5 12.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.468-.325"/></svg>`;
    const deleteIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z"/><path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4zM2.5 3h11V2h-11z"/></svg>`;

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

    function confirmDelete(title, description) {
        return showConfirm({
            title,
            description,
            choices: [
                { label: "Cancel", value: false, variant: "outline-secondary" },
                { label: "Delete", value: true, variant: "danger" },
            ],
        });
    }

    function tenderCategoryOptions(selectedId, placeholder) {
        const options = state.tenderCategories.map(
            (tenderCategory) =>
                `<option value="${tenderCategory.id}" ${
                    Number(selectedId) === Number(tenderCategory.id) ? "selected" : ""
                }>${escapeHtml(tenderCategory.name)}</option>`,
        );
        return [
            `<option value="" ${selectedId ? "" : "selected"}>${escapeHtml(placeholder)}</option>`,
            ...options,
        ].join("");
    }


    // ---------- Date-range Scan ----------

    function defaultScanDates() {
        const now = new Date();
        // Approximate IST offset for client defaults; server re-validates.
        const ist = new Date(now.getTime() + (5.5 * 60 - now.getTimezoneOffset()) * 60000);
        ist.setUTCDate(ist.getUTCDate() + 10);
        const key = ist.toISOString().slice(0, 10);
        return { start: key, end: key };
    }

    function openScanDateModal() {
        if (!scanDateModalElement || !scanDateForm) return;
        scanDateFormAlert?.classList.add("d-none");
        const defaults = defaultScanDates();
        if (scanDateStart) scanDateStart.value = defaults.start;
        if (scanDateEnd) scanDateEnd.value = defaults.end;
        bootstrap.Modal.getOrCreateInstance(scanDateModalElement).show();
    }

    scannerScanButton?.addEventListener("click", () => openScanDateModal());

    scanDateForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        scanDateFormAlert?.classList.add("d-none");
        const start = String(scanDateStart?.value || "").trim();
        const end = String(scanDateEnd?.value || "").trim();
        if (!start || !end) {
            showAlert(scanDateFormAlert, "Start and end dates are required.");
            return;
        }
        if (start > end) {
            showAlert(scanDateFormAlert, "Start date must be on or before end date.");
            return;
        }
        if (scanDateSubmitButton) scanDateSubmitButton.disabled = true;
        try {
            const { ok, data } = await apiRequest("/api/gem-scanner/scan", "POST", { start, end });
            if (!ok) {
                showAlert(scanDateFormAlert, data.error || "Failed to queue scan.");
                return;
            }
            bootstrap.Modal.getOrCreateInstance(scanDateModalElement).hide();
            showAlert(
                alertElement,
                data.message || "Scan queued. Track it under History.",
                "success",
            );
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (error) {
            console.error(error);
            showAlert(scanDateFormAlert, "Failed to queue scan.");
        } finally {
            if (scanDateSubmitButton) scanDateSubmitButton.disabled = false;
        }
    });

    // ---------- Categories (HammerByte) ----------

    function renderTenderCategories() {
        tenderCategoriesEmpty.classList.toggle("d-none", state.tenderCategories.length > 0);
        tenderCategoriesTableWrap.classList.toggle("d-none", state.tenderCategories.length === 0);
        if (!tenderCategoriesList) return;
        tenderCategoriesList.innerHTML = state.tenderCategories
            .map((tenderCategory) => {
                const assignedIds = new Set(
                    (tenderCategory.vendor_ids || []).map(Number).filter((id) => id >= 1),
                );
                const names = tenderCategory.vendor_names || [];
                const summary = names.length
                    ? `${names.length} vendor${names.length === 1 ? "" : "s"}`
                    : "No vendors";
                const vendorChecks = state.vendors.length
                    ? state.vendors
                          .map((vendor) => {
                              const checked = assignedIds.has(Number(vendor.id)) ? "checked" : "";
                              return `
                                <div class="form-check">
                                    <input
                                        class="form-check-input gem-category-vendor-option"
                                        type="checkbox"
                                        value="${vendor.id}"
                                        id="gem-cat-${tenderCategory.id}-vendor-${vendor.id}"
                                        ${checked}
                                    />
                                    <label class="form-check-label" for="gem-cat-${tenderCategory.id}-vendor-${vendor.id}">
                                        ${escapeHtml(vendor.name || "")}
                                    </label>
                                </div>`;
                          })
                          .join("")
                    : `<p class="text-secondary small mb-0">No vendors yet. Add them on the Vendors tab.</p>`;
                return `
                <div class="accordion-item" data-id="${tenderCategory.id}">
                    <h2 class="accordion-header d-flex align-items-stretch">
                        <button
                            class="accordion-button collapsed"
                            type="button"
                            data-bs-toggle="collapse"
                            data-bs-target="#gem-tender-cat-${tenderCategory.id}"
                            aria-expanded="false"
                            aria-controls="gem-tender-cat-${tenderCategory.id}"
                        >
                            <span class="me-2">${escapeHtml(tenderCategory.name)}</span>
                            <span class="text-secondary small">${escapeHtml(summary)}</span>
                        </button>
                        <div class="d-flex align-items-center gap-1 px-2 border-bottom">
                            <button type="button" class="btn btn-sm btn-outline-secondary gem-tender-category-edit-btn" title="Edit category" aria-label="Edit category">${editIcon}</button>
                            <button type="button" class="btn btn-sm btn-outline-danger gem-tender-category-delete-btn" title="Delete category" aria-label="Delete category">${deleteIcon}</button>
                        </div>
                    </h2>
                    <div
                        id="gem-tender-cat-${tenderCategory.id}"
                        class="accordion-collapse collapse"
                        data-bs-parent="#gem-tender-categories-list"
                    >
                        <div class="accordion-body">
                            <p class="small text-secondary">Assign vendors to this category.</p>
                            ${vendorChecks}
                            <button type="button" class="btn btn-sm btn-primary mt-3 gem-category-vendors-save">Save vendors</button>
                        </div>
                    </div>
                </div>`;
            })
            .join("");
    }

    async function loadTenderCategories() {
        const { ok, data } = await apiRequest("/api/gem-tender-categories");
        if (!ok) {
            showAlert(alertElement, data.error || "Failed to load categories.");
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }
        state.tenderCategories = data.categories || [];
        renderTenderCategories();
    }

    function openTenderCategoryModal(tenderCategory) {
        tenderCategoryFormAlert.classList.add("d-none");
        tenderCategoryIdInput.value = tenderCategory ? tenderCategory.id : "";
        tenderCategoryNameInput.value = tenderCategory ? tenderCategory.name : "";
        document.getElementById("gem-tender-category-modal-title").textContent = tenderCategory
            ? "Edit category"
            : "Add category";
        bootstrap.Modal.getOrCreateInstance(tenderCategoryModalElement).show();
    }

    tenderCategoryAddButton?.addEventListener("click", () => openTenderCategoryModal(null));

    tenderCategoryModalElement?.addEventListener("shown.bs.modal", () =>
        tenderCategoryNameInput.focus(),
    );

    tenderCategoryForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        tenderCategoryFormAlert.classList.add("d-none");
        const id = Number(tenderCategoryIdInput.value || 0);
        const name = tenderCategoryNameInput.value.trim();
        if (!name) {
            showAlert(tenderCategoryFormAlert, "Category name is required.");
            return;
        }

        tenderCategorySubmitButton.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                id ? `/api/gem-tender-categories/${id}` : "/api/gem-tender-categories",
                id ? "PATCH" : "POST",
                { name },
            );
            if (!ok) {
                showAlert(tenderCategoryFormAlert, data.error || "Failed to save category.");
                return;
            }
            bootstrap.Modal.getOrCreateInstance(tenderCategoryModalElement).hide();
            await loadTenderCategories();
        } catch (error) {
            console.error(error);
            showAlert(tenderCategoryFormAlert, "Failed to save category.");
        } finally {
            tenderCategorySubmitButton.disabled = false;
        }
    });

    tenderCategoriesList?.addEventListener("click", async (event) => {
        const item = event.target.closest(".accordion-item[data-id]");
        if (!item) return;
        const id = Number(item.dataset.id);
        const tenderCategory = state.tenderCategories.find((row) => Number(row.id) === id);
        if (!tenderCategory) return;

        if (event.target.closest(".gem-tender-category-edit-btn")) {
            openTenderCategoryModal(tenderCategory);
            return;
        }

        if (event.target.closest(".gem-tender-category-delete-btn")) {
            const confirmed = await confirmDelete(
                "Delete category",
                `Delete category "${tenderCategory.name}"?`,
            );
            if (!confirmed) return;
            try {
                const { ok, data } = await apiRequest(`/api/gem-tender-categories/${id}`, "DELETE");
                if (!ok) {
                    showAlert(alertElement, data.error || "Failed to delete category.");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    return;
                }
                await loadTenderCategories();
            } catch (error) {
                console.error(error);
                showAlert(alertElement, "Failed to delete category.");
                window.scrollTo({ top: 0, behavior: "smooth" });
            }
            return;
        }

        if (event.target.closest(".gem-category-vendors-save")) {
            const vendorIds = [...item.querySelectorAll(".gem-category-vendor-option:checked")]
                .map((input) => Number(input.value))
                .filter((vendorId) => vendorId >= 1);
            const saveButton = event.target.closest(".gem-category-vendors-save");
            saveButton.disabled = true;
            try {
                const { ok, data } = await apiRequest(
                    `/api/gem-vendors/by-category/${id}`,
                    "PATCH",
                    { vendor_ids: vendorIds },
                );
                if (!ok) {
                    showAlert(alertElement, data.error || "Failed to save vendors.");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    return;
                }
                showAlert(alertElement, "Vendors saved.", "success");
                await loadTenderCategories();
            } catch (error) {
                console.error(error);
                showAlert(alertElement, "Failed to save vendors.");
                window.scrollTo({ top: 0, behavior: "smooth" });
            } finally {
                saveButton.disabled = false;
            }
        }
    });

    // ---------- In scope phrases ----------

    function renderPhrases() {
        document
            .getElementById("gem-phrases-warning")
            ?.classList.toggle("d-none", state.phrases.length > 0);
        phrasesEmpty.classList.toggle("d-none", state.phrases.length > 0);
        phrasesTableWrap.classList.toggle("d-none", state.phrases.length === 0);
        const query = phrasesSearch.value.trim().toLowerCase();
        const matches = query
            ? state.phrases.filter((item) => String(item.phrase).toLowerCase().includes(query))
            : state.phrases;
        const shown = matches.slice(0, phrasesVisibleLimit);

        phrasesNoMatch.classList.toggle("d-none", !state.phrases.length || matches.length > 0);
        phrasesMoreWrap.classList.toggle("d-none", matches.length <= shown.length);
        phrasesCount.textContent = state.phrases.length
            ? `Showing ${shown.length} of ${matches.length}${
                  query ? ` matching (${state.phrases.length} total)` : ""
              }`
            : "";
        phrasesGrid.innerHTML = shown
            .map(
                (item) => `
                <div class="col" data-id="${item.id}">
                    <div class="d-flex align-items-center justify-content-between gap-2 border rounded px-2 py-1 h-100"
                        title="Added on ${escapeHtml(String(item.created_on || "").slice(0, 10))}">
                        <span class="text-break">${escapeHtml(item.phrase)}</span>
                        <div class="btn-group btn-group-sm flex-shrink-0">
                            <button type="button" class="btn btn-outline-secondary gem-phrase-edit-btn" title="Edit phrase" aria-label="Edit phrase">${editIcon}</button>
                            <button type="button" class="btn btn-outline-danger gem-phrase-delete-btn" title="Delete phrase" aria-label="Delete phrase">${deleteIcon}</button>
                        </div>
                    </div>
                </div>`,
            )
            .join("");
    }

    let phrasesSearchTimer = null;
    phrasesSearch?.addEventListener("input", () => {
        clearTimeout(phrasesSearchTimer);
        phrasesSearchTimer = setTimeout(() => {
            phrasesVisibleLimit = PHRASES_PAGE_SIZE;
            renderPhrases();
        }, 150);
    });
    phrasesSearchClear?.addEventListener("click", () => {
        phrasesSearch.value = "";
        phrasesVisibleLimit = PHRASES_PAGE_SIZE;
        renderPhrases();
        phrasesSearch.focus();
    });
    phrasesMoreButton?.addEventListener("click", () => {
        phrasesVisibleLimit += PHRASES_PAGE_SIZE;
        renderPhrases();
    });

    async function loadPhrases() {
        const { ok, data } = await apiRequest("/api/gem-in-scope-phrases");
        if (!ok) {
            showAlert(alertElement, data.error || "Failed to load phrases.");
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }
        state.phrases = data.phrases || [];
        renderPhrases();
    }

    function openPhraseModal(item) {
        phraseFormAlert.classList.add("d-none");
        phraseIdInput.value = item ? item.id : "";
        phraseInput.value = item ? item.phrase : "";
        document.getElementById("gem-phrase-modal-title").textContent = item
            ? "Edit phrase"
            : "Add phrase";
        bootstrap.Modal.getOrCreateInstance(phraseModalElement).show();
    }

    phraseAddButton?.addEventListener("click", () => openPhraseModal(null));
    phraseModalElement?.addEventListener("shown.bs.modal", () => phraseInput.focus());

    phraseForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        phraseFormAlert.classList.add("d-none");
        const id = Number(phraseIdInput.value || 0);
        const phrase = phraseInput.value.trim();
        if (!phrase) {
            showAlert(phraseFormAlert, "Phrase is required.");
            return;
        }

        phraseSubmitButton.disabled = true;
        try {
            const { ok, data } = await apiRequest(
                id ? `/api/gem-in-scope-phrases/${id}` : "/api/gem-in-scope-phrases",
                id ? "PATCH" : "POST",
                { phrase },
            );
            if (!ok) {
                showAlert(phraseFormAlert, data.error || "Failed to save phrase.");
                return;
            }
            bootstrap.Modal.getOrCreateInstance(phraseModalElement).hide();
            await loadPhrases();
        } catch (error) {
            console.error(error);
            showAlert(phraseFormAlert, "Failed to save phrase.");
        } finally {
            phraseSubmitButton.disabled = false;
        }
    });

    phrasesGrid?.addEventListener("click", async (event) => {
        const row = event.target.closest("[data-id]");
        if (!row) return;
        const id = Number(row.dataset.id);
        const item = state.phrases.find((entry) => Number(entry.id) === id);
        if (!item) return;

        if (event.target.closest(".gem-phrase-edit-btn")) {
            openPhraseModal(item);
            return;
        }

        if (event.target.closest(".gem-phrase-delete-btn")) {
            const confirmed = await confirmDelete(
                "Delete phrase",
                `Delete in scope phrase "${item.phrase}"?`,
            );
            if (!confirmed) return;
            try {
                const { ok, data } = await apiRequest(`/api/gem-in-scope-phrases/${id}`, "DELETE");
                if (!ok) {
                    showAlert(alertElement, data.error || "Failed to delete phrase.");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    return;
                }
                await loadPhrases();
            } catch (error) {
                console.error(error);
                showAlert(alertElement, "Failed to delete phrase.");
                window.scrollTo({ top: 0, behavior: "smooth" });
            }
        }
    });

    function renderAll() {
        renderTenderCategories();
        renderPhrases();
    }

    renderAll();
})();
