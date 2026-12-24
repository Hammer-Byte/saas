(() => {
    const page = window.__GEM_CATEGORIES_PAGE__ || {};

    const state = {
        tenderCategories: page.tenderCategories || [],
        phrases: page.inScopePhrases || [],
        kindLabels: page.kindLabels || {},
    };

    const alertElement = document.getElementById("gem-scanner-alert");
    const scannerScanButton = document.getElementById("gem-scanner-scan-btn");
    const scannerTabs = document.getElementById("gem-scanner-tabs");
    const scanDateModalElement = document.getElementById("gem-scan-date-modal");
    const scanDateForm = document.getElementById("gem-scan-date-form");
    const scanDateFormAlert = document.getElementById("gem-scan-date-form-alert");
    const scanDateStart = document.getElementById("gem-scan-date-start");
    const scanRunAsWrap = document.getElementById("gem-scan-run-as-wrap");
    const scanRunAsSelect = document.getElementById("gem-scan-run-as");
    const scanDateEnd = document.getElementById("gem-scan-date-end");
    const scanDateSubmitButton = document.getElementById("gem-scan-date-submit-btn");

    const tenderCategoriesList = document.getElementById("gem-tender-categories-list");
    const tenderCategoriesEmpty = document.getElementById("gem-tender-categories-empty");
    const tenderCategoriesNoMatch = document.getElementById("gem-tender-categories-no-match");
    const tenderCategoriesTableWrap = document.getElementById("gem-tender-categories-table-wrap");
    const tenderCategoriesSearch = document.getElementById("gem-tender-categories-search");
    const tenderCategoriesSearchClear = document.getElementById("gem-tender-categories-search-clear");
    const tenderCategoriesCount = document.getElementById("gem-tender-categories-count");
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

    // "Run as" list comes from the page data; hidden when the user may not pick someone else.
    function fillScanRunAs() {
        const users = window.__GEM_AI_SCAN__?.runAsUsers || [];
        if (!scanRunAsSelect || !scanRunAsWrap) return;
        scanRunAsWrap.classList.toggle("d-none", users.length < 2);
        const currentId = Number(window.__GEM_AI_SCAN__?.currentUserId);
        scanRunAsSelect.replaceChildren(
            ...users.map((user) => new Option(user.name, user.id, false, Number(user.id) === currentId)),
        );
    }

    function openScanDateModal() {
        if (!scanDateModalElement || !scanDateForm) return;
        scanDateFormAlert?.classList.add("d-none");
        const defaults = defaultScanDates();
        if (scanDateStart) scanDateStart.value = defaults.start;
        if (scanDateEnd) scanDateEnd.value = defaults.end;
        fillScanRunAs();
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
            const { ok, data } = await apiRequest("/api/gem-scanner/scan", "POST", {
                start,
                end,
                ...(scanRunAsSelect && !scanRunAsWrap.classList.contains("d-none") && scanRunAsSelect.value
                    ? { run_as_user_id: Number(scanRunAsSelect.value) }
                    : {}),
            });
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

    function quantitySummary(category) {
        if (!Number(category.quantity_applicable)) return "—";
        const min = category.quantity_min ?? "";
        const max = category.quantity_max ?? "";
        return `${min}–${max}`;
    }

    function renderTenderCategories() {
        const hasRows = state.tenderCategories.length > 0;
        tenderCategoriesEmpty?.classList.toggle("d-none", hasRows);
        tenderCategoriesTableWrap?.classList.toggle("d-none", !hasRows);
        if (!tenderCategoriesList) return;

        const query = String(tenderCategoriesSearch?.value || "")
            .trim()
            .toLowerCase();
        const matches = query
            ? state.tenderCategories.filter((row) =>
                  String(row.name || "")
                      .toLowerCase()
                      .includes(query),
              )
            : state.tenderCategories;

        tenderCategoriesNoMatch?.classList.toggle("d-none", !hasRows || matches.length > 0);
        if (tenderCategoriesCount) {
            tenderCategoriesCount.textContent = hasRows
                ? `${matches.length} of ${state.tenderCategories.length}`
                : "";
        }

        tenderCategoriesList.innerHTML = matches
            .map((tenderCategory) => {
                const kind =
                    state.kindLabels[tenderCategory.kind] ||
                    tenderCategory.kind ||
                    "Product";
                const active = Number(tenderCategory.active) !== 0;
                const phraseCount = Number(tenderCategory.phrase_count || 0);
                const vendorCount = (tenderCategory.vendor_ids || []).length;
                return `
                <tr class="gem-tender-category-row" data-id="${tenderCategory.id}" role="link" tabindex="0" style="cursor:pointer;">
                    <td class="fw-medium">${escapeHtml(tenderCategory.name)}</td>
                    <td>${escapeHtml(kind)}</td>
                    <td>
                        <span class="badge ${active ? "text-bg-success" : "text-bg-secondary"}">
                            ${active ? "Active" : "Inactive"}
                        </span>
                    </td>
                    <td>${escapeHtml(quantitySummary(tenderCategory))}</td>
                    <td>${phraseCount}</td>
                    <td>${vendorCount}</td>
                </tr>`;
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
        if (data.kindLabels) state.kindLabels = data.kindLabels;
        renderTenderCategories();
    }

    function openTenderCategoryModal() {
        tenderCategoryFormAlert.classList.add("d-none");
        tenderCategoryIdInput.value = "";
        tenderCategoryNameInput.value = "";
        document.getElementById("gem-tender-category-modal-title").textContent = "Add category";
        bootstrap.Modal.getOrCreateInstance(tenderCategoryModalElement).show();
    }

    tenderCategoryAddButton?.addEventListener("click", () => openTenderCategoryModal());

    tenderCategoryModalElement?.addEventListener("shown.bs.modal", () =>
        tenderCategoryNameInput.focus(),
    );

    tenderCategoryForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        tenderCategoryFormAlert.classList.add("d-none");
        const name = tenderCategoryNameInput.value.trim();
        if (!name) {
            showAlert(tenderCategoryFormAlert, "Category name is required.");
            return;
        }

        tenderCategorySubmitButton.disabled = true;
        try {
            const { ok, data } = await apiRequest("/api/gem-tender-categories", "POST", { name });
            if (!ok) {
                showAlert(tenderCategoryFormAlert, data.error || "Failed to save category.");
                return;
            }
            bootstrap.Modal.getOrCreateInstance(tenderCategoryModalElement).hide();
            const id = Number(data.category?.id);
            if (id >= 1) {
                window.location.href = `/app/gem-categories/${id}`;
                return;
            }
            await loadTenderCategories();
        } catch (error) {
            console.error(error);
            showAlert(tenderCategoryFormAlert, "Failed to save category.");
        } finally {
            tenderCategorySubmitButton.disabled = false;
        }
    });

    function openCategoryDetail(id) {
        if (!(Number(id) >= 1)) return;
        window.location.href = `/app/gem-categories/${Number(id)}`;
    }

    tenderCategoriesList?.addEventListener("click", (event) => {
        const row = event.target.closest("tr.gem-tender-category-row[data-id]");
        if (!row) return;
        openCategoryDetail(row.dataset.id);
    });

    tenderCategoriesList?.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const row = event.target.closest("tr.gem-tender-category-row[data-id]");
        if (!row) return;
        event.preventDefault();
        openCategoryDetail(row.dataset.id);
    });

    let categoriesSearchTimer = null;
    tenderCategoriesSearch?.addEventListener("input", () => {
        clearTimeout(categoriesSearchTimer);
        categoriesSearchTimer = setTimeout(() => renderTenderCategories(), 150);
    });
    tenderCategoriesSearchClear?.addEventListener("click", () => {
        if (tenderCategoriesSearch) tenderCategoriesSearch.value = "";
        renderTenderCategories();
        tenderCategoriesSearch?.focus();
    });

    // ---------- In scope phrases (legacy pane removed; keep helpers no-ops when DOM absent) ----------

    function renderPhrases() {
        if (!phrasesGrid || !phrasesEmpty || !phrasesTableWrap) return;
        document
            .getElementById("gem-phrases-warning")
            ?.classList.toggle("d-none", state.phrases.length > 0);
        phrasesEmpty.classList.toggle("d-none", state.phrases.length > 0);
        phrasesTableWrap.classList.toggle("d-none", state.phrases.length === 0);
        const query = String(phrasesSearch?.value || "")
            .trim()
            .toLowerCase();
        const matches = query
            ? state.phrases.filter((item) => String(item.phrase).toLowerCase().includes(query))
            : state.phrases;
        const shown = matches.slice(0, phrasesVisibleLimit);

        phrasesNoMatch?.classList.toggle("d-none", !state.phrases.length || matches.length > 0);
        phrasesMoreWrap?.classList.toggle("d-none", matches.length <= shown.length);
        if (phrasesCount) {
            phrasesCount.textContent = state.phrases.length
                ? `Showing ${shown.length} of ${matches.length}${
                      query ? ` matching (${state.phrases.length} total)` : ""
                  }`
                : "";
        }
        phrasesGrid.innerHTML = shown
            .map((item) => {
                const cats = (item.categories || [])
                    .map((cat) => escapeHtml(cat.name))
                    .join(", ");
                return `
                <div class="col" data-id="${item.id}">
                    <div class="d-flex align-items-center justify-content-between gap-2 border rounded px-2 py-1 h-100"
                        title="Added on ${escapeHtml(String(item.created_on || "").slice(0, 10))}">
                        <div class="min-w-0">
                            <div class="text-break">${escapeHtml(item.phrase)}</div>
                            <div class="text-secondary small text-truncate">${cats || "Unassigned"}</div>
                        </div>
                        <div class="flex-shrink-0">
                            ${window.renderIconActionsHtml({
                                editClass: "gem-phrase-edit-btn",
                                deleteClass: "gem-phrase-delete-btn",
                                editTitle: "Edit phrase",
                                deleteTitle: "Delete phrase",
                            })}
                        </div>
                    </div>
                </div>`;
            })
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
        if (phrasesSearch) phrasesSearch.value = "";
        phrasesVisibleLimit = PHRASES_PAGE_SIZE;
        renderPhrases();
        phrasesSearch?.focus();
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
