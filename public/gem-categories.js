(() => {
    const page = window.__GEM_CATEGORIES_PAGE__ || {};

    const state = {
        tenderCategories: page.tenderCategories || [],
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
        const users = window.__GEM_SCAN_PAGE__?.runAsUsers || [];
        if (!scanRunAsSelect || !scanRunAsWrap) return;
        scanRunAsWrap.classList.toggle("d-none", users.length < 2);
        const currentId = Number(window.__GEM_SCAN_PAGE__?.currentUserId);
        scanRunAsSelect.replaceChildren(
            ...users.map((user) => new Option(user.name, user.id, false, Number(user.id) === currentId)),
        );
    }

    // One checkbox per active category; only the ticked ones are scanned. Categories without search keywords are disabled.
    const scanCategoriesBox = document.getElementById("gem-scan-categories");
    const scanCategoriesHint = document.getElementById("gem-scan-categories-hint");

    function selectedScanCategoryIds() {
        return [...(scanCategoriesBox?.querySelectorAll("input[type=checkbox]:checked") || [])].map((input) =>
            Number(input.value),
        );
    }

    function showScanCategoryHint() {
        if (!scanCategoriesHint) return;
        const count = selectedScanCategoryIds().length;
        scanCategoriesHint.textContent = count
            ? `${count} categor${count === 1 ? "y" : "ies"} will be scanned.`
            : "Tick at least one category.";
    }

    function fillScanCategories() {
        if (!scanCategoriesBox) return;
        const active = state.tenderCategories.filter((category) => Number(category.active) !== 0);
        scanCategoriesBox.innerHTML = active.length
            ? active
                  .map((category) => {
                      const count = Number(category.keyword_count || 0);
                      return `<div class="form-check">
                        <input class="form-check-input" type="checkbox" id="gem-scan-cat-${category.id}" value="${category.id}" ${count ? "checked" : "disabled"} />
                        <label class="form-check-label ${count ? "" : "text-secondary"}" for="gem-scan-cat-${category.id}">
                            ${escapeHtml(category.name)}
                            <span class="small text-secondary">${count ? `· ${count} search keyword${count === 1 ? "" : "s"}` : "· no search keywords"}</span>
                        </label>
                    </div>`;
                  })
                  .join("")
            : '<span class="text-secondary small">No active categories.</span>';
        showScanCategoryHint();
    }

    scanCategoriesBox?.addEventListener("change", showScanCategoryHint);
    document.getElementById("gem-scan-categories-all")?.addEventListener("click", () => {
        scanCategoriesBox?.querySelectorAll("input[type=checkbox]:not(:disabled)").forEach((input) => (input.checked = true));
        showScanCategoryHint();
    });
    document.getElementById("gem-scan-categories-none")?.addEventListener("click", () => {
        scanCategoriesBox?.querySelectorAll("input[type=checkbox]").forEach((input) => (input.checked = false));
        showScanCategoryHint();
    });

    function openScanDateModal() {
        if (!scanDateModalElement || !scanDateForm) return;
        scanDateFormAlert?.classList.add("d-none");
        const defaults = defaultScanDates();
        if (scanDateStart) scanDateStart.value = defaults.start;
        if (scanDateEnd) scanDateEnd.value = defaults.end;
        fillScanRunAs();
        fillScanCategories();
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
        const category_ids = selectedScanCategoryIds();
        if (!category_ids.length) {
            showAlert(scanDateFormAlert, "Tick at least one category to scan.");
            return;
        }
        if (scanDateSubmitButton) scanDateSubmitButton.disabled = true;
        try {
            const { ok, data } = await apiRequest("/api/gem-scanner/scan", "POST", {
                start,
                end,
                category_ids,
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
                const keywordCount = Number(tenderCategory.keyword_count || 0);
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
                    <td>${keywordCount}</td>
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

    function renderAll() {
        renderTenderCategories();
    }

    renderAll();
})();
