(() => {
    const page = document.getElementById("gem-vendor-page");
    const vendorId = Number(page?.dataset.vendorId || 0);
    const seed = window.__GEM_VENDOR_PAGE__ || {};

    const pageAlert = document.getElementById("gem-vendor-alert");
    const detailsForm = document.getElementById("gem-vendor-details-form");
    const detailsFormAlert = document.getElementById("gem-vendor-details-form-alert");
    const saveButton = document.getElementById("gem-vendor-save-btn");
    const deleteVendorButton = document.getElementById("gem-vendor-delete-btn");

    const vendorNameInput = document.getElementById("vendor-name");
    const vendorWebsiteInput = document.getElementById("vendor-website");
    const vendorDescriptionInput = document.getElementById("vendor-description");
    const vendorActiveInput = document.getElementById("vendor-active");
    const vendorPendingActionInput = document.getElementById("vendor-pending-action");
    const vendorEmailsList = document.getElementById("vendor-emails-list");
    const vendorPhonesList = document.getElementById("vendor-phones-list");
    const vendorEmailAddButton = document.getElementById("vendor-email-add-btn");
    const vendorPhoneAddButton = document.getElementById("vendor-phone-add-btn");

    // ---------- Details contacts ----------

    function addEmailRow(value = "") {
        if (!vendorEmailsList) return;
        const wrap = document.createElement("div");
        wrap.className = "input-group mb-2 vendor-email-row";
        wrap.innerHTML = `
            <input type="email" class="form-control vendor-email-input" maxlength="255" placeholder="name@example.com" value="" />
            <button type="button" class="btn btn-outline-danger vendor-email-remove" aria-label="Remove email">Remove</button>
        `;
        wrap.querySelector(".vendor-email-input").value = value;
        vendorEmailsList.appendChild(wrap);
    }

    function addPhoneRow(phone = { number: "", whatsapp: false }) {
        if (!vendorPhonesList) return;
        const wrap = document.createElement("div");
        wrap.className = "d-flex flex-wrap align-items-center gap-2 mb-2 vendor-phone-row";
        const switchId = `vendor-phone-wa-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        wrap.innerHTML = `
            <input type="text" class="form-control vendor-phone-input" maxlength="64" placeholder="Phone number" style="min-width: 12rem; flex: 1;" />
            <div class="form-check form-switch mb-0">
                <input class="form-check-input vendor-phone-whatsapp" type="checkbox" role="switch" id="${switchId}" />
                <label class="form-check-label" for="${switchId}">WhatsApp</label>
            </div>
            <button type="button" class="btn btn-outline-danger btn-sm vendor-phone-remove" aria-label="Remove phone">Remove</button>
        `;
        wrap.querySelector(".vendor-phone-input").value = phone.number || "";
        wrap.querySelector(".vendor-phone-whatsapp").checked = !!phone.whatsapp;
        vendorPhonesList.appendChild(wrap);
    }

    function resetContactRows({ emails = [""], phones = [{ number: "", whatsapp: false }] } = {}) {
        if (vendorEmailsList) vendorEmailsList.innerHTML = "";
        if (vendorPhonesList) vendorPhonesList.innerHTML = "";
        (emails.length ? emails : [""]).forEach((email) => addEmailRow(email));
        (phones.length ? phones : [{ number: "", whatsapp: false }]).forEach((phone) =>
            addPhoneRow(phone),
        );
    }

    function collectedEmails() {
        if (!vendorEmailsList) return [];
        return [...vendorEmailsList.querySelectorAll(".vendor-email-input")]
            .map((input) => input.value.trim())
            .filter(Boolean);
    }

    function collectedPhones() {
        if (!vendorPhonesList) return [];
        return [...vendorPhonesList.querySelectorAll(".vendor-phone-row")]
            .map((row) => ({
                number: row.querySelector(".vendor-phone-input")?.value.trim() || "",
                whatsapp: !!row.querySelector(".vendor-phone-whatsapp")?.checked,
            }))
            .filter((phone) => phone.number);
    }

    resetContactRows({
        emails: Array.isArray(seed.emails) && seed.emails.length ? seed.emails : [""],
        phones:
            Array.isArray(seed.phones) && seed.phones.length
                ? seed.phones
                : [{ number: "", whatsapp: false }],
    });

    vendorEmailAddButton?.addEventListener("click", () => addEmailRow(""));
    vendorPhoneAddButton?.addEventListener("click", () => addPhoneRow());

    vendorEmailsList?.addEventListener("click", (event) => {
        if (!event.target.closest(".vendor-email-remove")) return;
        const row = event.target.closest(".vendor-email-row");
        if (!row) return;
        if (vendorEmailsList.querySelectorAll(".vendor-email-row").length <= 1) {
            row.querySelector(".vendor-email-input").value = "";
            return;
        }
        row.remove();
    });

    vendorPhonesList?.addEventListener("click", (event) => {
        if (!event.target.closest(".vendor-phone-remove")) return;
        const row = event.target.closest(".vendor-phone-row");
        if (!row) return;
        if (vendorPhonesList.querySelectorAll(".vendor-phone-row").length <= 1) {
            row.querySelector(".vendor-phone-input").value = "";
            row.querySelector(".vendor-phone-whatsapp").checked = false;
            return;
        }
        row.remove();
    });

    detailsForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(detailsFormAlert);
        if (!(vendorId >= 1)) {
            showAlert(detailsFormAlert, "Vendor is missing.", "danger");
            return;
        }

        const name = String(vendorNameInput?.value || "").trim();
        const website = String(vendorWebsiteInput?.value || "").trim();
        const description = String(vendorDescriptionInput?.value || "").trim();
        const active = !!vendorActiveInput?.checked;
        const pending_action = String(vendorPendingActionInput?.value || "").trim();
        const emails = collectedEmails();
        const phones = collectedPhones();

        if (!name) {
            showAlert(detailsFormAlert, "Name is required.", "danger");
            return;
        }
        if (!emails.length) {
            showAlert(detailsFormAlert, "At least one email is required.", "danger");
            return;
        }
        if (!phones.length) {
            showAlert(detailsFormAlert, "At least one phone number is required.", "danger");
            return;
        }

        if (saveButton) saveButton.disabled = true;
        try {
            const response = await fetch(`/api/gem-vendors/${vendorId}`, {
                method: "PATCH",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    website,
                    description,
                    active,
                    pending_action,
                    emails,
                    phones,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(detailsFormAlert, data.error || "Failed to save vendor.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(detailsFormAlert, "Failed to save vendor.", "danger");
        } finally {
            if (saveButton) saveButton.disabled = false;
        }
    });

    deleteVendorButton?.addEventListener("click", async () => {
        const confirmed = await window.showConfirm({
            title: "Delete vendor?",
            description: "This removes the vendor from the catalog and from any tenders.",
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) return;
        try {
            const response = await fetch(`/api/gem-vendors/${vendorId}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to delete vendor.", "danger");
                return;
            }
            window.location.href = "/app/gem-categories?tab=vendors";
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to delete vendor.", "danger");
        }
    });

    // Keep ?tab= in the URL when switching tabs
    document.getElementById("gem-vendor-details-tab")?.addEventListener("shown.bs.tab", () => {
        const url = new URL(window.location.href);
        url.searchParams.delete("tab");
        window.history.replaceState({}, "", url);
    });
    document.getElementById("gem-vendor-phrases-tab")?.addEventListener("shown.bs.tab", () => {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", "phrases");
        window.history.replaceState({}, "", url);
    });
    document.getElementById("gem-vendor-documents-tab")?.addEventListener("shown.bs.tab", () => {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", "documents");
        window.history.replaceState({}, "", url);
    });

    // ---------- Product phrases ----------

    const phraseInput = document.getElementById("gem-vendor-phrase-input");
    const phraseAddButton = document.getElementById("gem-vendor-phrase-add-btn");
    const phrasesList = document.getElementById("gem-vendor-phrases-list");
    const phrasesEmpty = document.getElementById("gem-vendor-phrases-empty");
    const escapeHtml = (value) =>
        typeof window.escapeHtml === "function" ? window.escapeHtml(value) : String(value || "");
    let productPhrases = Array.isArray(seed.productPhrases) ? [...seed.productPhrases] : [];

    function renderProductPhrases() {
        phrasesEmpty?.classList.toggle("d-none", productPhrases.length > 0);
        if (!phrasesList) return;
        phrasesList.innerHTML = productPhrases
            .map(
                (row) => `
                <li class="list-group-item d-flex justify-content-between align-items-center gap-2 px-0" data-id="${row.id}">
                    <span class="text-break">${escapeHtml(row.phrase || "")}</span>
                    <button type="button" class="btn btn-sm btn-outline-danger gem-vendor-phrase-remove">Remove</button>
                </li>`,
            )
            .join("");
    }

    async function addProductPhrase() {
        const phrase = String(phraseInput?.value || "").trim();
        if (!phrase || !(vendorId >= 1)) return;
        phraseAddButton.disabled = true;
        try {
            const response = await fetch(`/api/gem-vendors/${vendorId}/product-phrases`, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ phrase }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to add phrase.", "danger");
                return;
            }
            productPhrases = Array.isArray(data.phrases) ? data.phrases : productPhrases;
            if (phraseInput) phraseInput.value = "";
            renderProductPhrases();
            showAlert(pageAlert, "", "success");
            pageAlert?.classList.add("d-none");
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to add phrase.", "danger");
        } finally {
            phraseAddButton.disabled = false;
        }
    }

    phraseAddButton?.addEventListener("click", () => addProductPhrase());
    phraseInput?.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            addProductPhrase();
        }
    });
    phrasesList?.addEventListener("click", async (event) => {
        const button = event.target.closest(".gem-vendor-phrase-remove");
        if (!button) return;
        const row = button.closest("[data-id]");
        const phraseId = Number(row?.dataset.id || 0);
        if (!(phraseId >= 1)) return;
        try {
            const response = await fetch(
                `/api/gem-vendors/${vendorId}/product-phrases/${phraseId}`,
                { method: "DELETE", credentials: "same-origin" },
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to remove phrase.", "danger");
                return;
            }
            productPhrases = Array.isArray(data.phrases) ? data.phrases : productPhrases;
            renderProductPhrases();
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to remove phrase.", "danger");
        }
    });
    renderProductPhrases();

    // ---------- Documents tab ----------

    const form = document.getElementById("document-form");
    const formAlert = document.getElementById("document-form-alert");
    const docsPageAlert = document.getElementById("gem-vendor-documents-alert");
    const modalElement = document.getElementById("document-modal");
    const modalLabel = document.getElementById("document-modal-label");
    const submitButton = document.getElementById("document-submit-btn");
    const openAddButton = document.getElementById("open-add-document-btn");
    const searchInput = document.getElementById("documents-search");
    const tableBody = document.getElementById("documents-tbody");
    const emptyState = document.getElementById("documents-empty");
    const tableWrap = document.getElementById("documents-table-wrap");
    const progressWrap = document.getElementById("document-upload-progress");
    const progressBar = document.getElementById("document-upload-bar");
    const progressBarHost = document.getElementById("document-upload-progressbar");
    const progressStatus = document.getElementById("document-upload-status");
    const progressPercent = document.getElementById("document-upload-percent");
    const selectAllCheckbox = document.getElementById("documents-select-all");
    const bulkBar = document.getElementById("gem-vendor-documents-bulk-bar");
    const selectedCountLabel = document.getElementById("gem-vendor-documents-selected-count");
    const bulkDeleteBtn = document.getElementById("gem-vendor-documents-bulk-delete-btn");
    const bulkClearBtn = document.getElementById("gem-vendor-documents-bulk-clear-btn");

    const idInput = form?.elements.namedItem("id");
    const fileInput = form?.elements.namedItem("file");
    const descriptionInput = form?.elements.namedItem("description");
    const fileHint = document.getElementById("document-file-hint");

    function setUploadProgress(percent, statusText) {
        const value = Math.max(0, Math.min(100, Math.round(percent)));
        progressWrap?.classList.remove("d-none");
        if (progressBar) progressBar.style.width = `${value}%`;
        if (progressBarHost) progressBarHost.setAttribute("aria-valuenow", String(value));
        if (progressPercent) progressPercent.textContent = `${value}%`;
        if (progressStatus && statusText) progressStatus.textContent = statusText;
    }

    function hideUploadProgress() {
        progressWrap?.classList.add("d-none");
        if (progressBar) progressBar.style.width = "0%";
        if (progressBarHost) progressBarHost.setAttribute("aria-valuenow", "0");
        if (progressPercent) progressPercent.textContent = "0%";
        if (progressStatus) progressStatus.textContent = "Uploading…";
    }

    function resetDocumentForm() {
        form?.reset();
        if (idInput) idInput.value = "";
        hideAlert(formAlert);
        hideUploadProgress();
    }

    function openAddModal() {
        resetDocumentForm();
        if (modalLabel) modalLabel.textContent = "Add document";
        if (submitButton) submitButton.textContent = "Upload";
        if (fileInput) fileInput.required = true;
        fileHint?.classList.add("d-none");
    }

    function openEditModal(row) {
        hideAlert(formAlert);
        hideUploadProgress();
        if (modalLabel) modalLabel.textContent = "Edit document";
        if (submitButton) submitButton.textContent = "Save";
        if (idInput) idInput.value = row.dataset.id || "";
        if (descriptionInput) descriptionInput.value = row.dataset.description || "";
        if (fileInput) {
            fileInput.value = "";
            fileInput.required = false;
        }
        fileHint?.classList.remove("d-none");
    }

    function visibleRows() {
        if (!tableBody) return [];
        return [...tableBody.querySelectorAll("tr[data-id]")].filter(
            (row) => !row.classList.contains("d-none"),
        );
    }

    function selectedCheckboxes() {
        if (!tableBody) return [];
        return [...tableBody.querySelectorAll(".document-select:checked")].filter(
            (input) => !input.closest("tr")?.classList.contains("d-none"),
        );
    }

    function syncBulkBar() {
        const selected = selectedCheckboxes();
        const count = selected.length;
        if (selectedCountLabel) selectedCountLabel.textContent = `${count} selected`;
        bulkBar?.classList.toggle("d-none", count === 0);
        if (bulkDeleteBtn) bulkDeleteBtn.disabled = count === 0;

        if (selectAllCheckbox) {
            const visibles = visibleRows();
            const visibleChecks = visibles
                .map((row) => row.querySelector(".document-select"))
                .filter(Boolean);
            const checkedVisible = visibleChecks.filter((input) => input.checked).length;
            selectAllCheckbox.checked =
                visibleChecks.length > 0 && checkedVisible === visibleChecks.length;
            selectAllCheckbox.indeterminate =
                checkedVisible > 0 && checkedVisible < visibleChecks.length;
        }
    }

    function clearSelection() {
        if (!tableBody) return;
        for (const input of tableBody.querySelectorAll(".document-select")) {
            input.checked = false;
        }
        if (selectAllCheckbox) {
            selectAllCheckbox.checked = false;
            selectAllCheckbox.indeterminate = false;
        }
        syncBulkBar();
    }

    function applySearch() {
        if (!tableBody) return;
        const query = (searchInput?.value || "").trim().toLowerCase();
        const rows = [...tableBody.querySelectorAll("tr[data-id]")];
        rows.forEach((row) => {
            const haystack = [row.dataset.name || "", row.dataset.description || ""]
                .join(" ")
                .toLowerCase();
            row.classList.toggle("d-none", Boolean(query) && !haystack.includes(query));
            if (row.classList.contains("d-none")) {
                const checkbox = row.querySelector(".document-select");
                if (checkbox) checkbox.checked = false;
            }
        });
        const hasVisible = rows.some((row) => !row.classList.contains("d-none"));
        emptyState?.classList.toggle("d-none", hasVisible);
        tableWrap?.classList.toggle("d-none", !hasVisible);
        syncBulkBar();
    }

    function uploadWithProgress({ url, method, body }) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open(method, url);
            xhr.withCredentials = true;
            xhr.upload.addEventListener("progress", (event) => {
                if (!event.lengthComputable) {
                    setUploadProgress(0, "Uploading…");
                    return;
                }
                setUploadProgress((event.loaded / event.total) * 100, "Uploading…");
            });
            xhr.upload.addEventListener("load", () => setUploadProgress(100, "Processing…"));
            xhr.addEventListener("load", () => {
                let data = {};
                try {
                    data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
                } catch {
                    data = { error: xhr.responseText?.slice(0, 300) || "Invalid server response" };
                }
                if (!data.error && !(xhr.status >= 200 && xhr.status < 300)) {
                    data.error = `Upload failed (HTTP ${xhr.status})`;
                }
                resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, data });
            });
            xhr.addEventListener("error", () => reject(new Error("Network error")));
            xhr.addEventListener("abort", () => reject(new Error("Upload aborted")));
            xhr.send(body);
        });
    }

    async function deleteDocumentById(id) {
        const response = await fetch(`/api/gem-vendor-documents/${id}`, {
            method: "DELETE",
            credentials: "same-origin",
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, data };
    }

    openAddButton?.addEventListener("click", openAddModal);
    searchInput?.addEventListener("input", applySearch);

    tableBody?.addEventListener("change", (event) => {
        if (event.target?.classList?.contains("document-select")) syncBulkBar();
    });

    selectAllCheckbox?.addEventListener("change", () => {
        const checked = !!selectAllCheckbox.checked;
        for (const row of visibleRows()) {
            const checkbox = row.querySelector(".document-select");
            if (checkbox) checkbox.checked = checked;
        }
        syncBulkBar();
    });

    bulkClearBtn?.addEventListener("click", clearSelection);

    bulkDeleteBtn?.addEventListener("click", async () => {
        const selected = selectedCheckboxes();
        if (!selected.length) return;
        const confirmed = await window.showConfirm({
            title: "Delete documents?",
            description: `This will permanently delete ${selected.length} document(s).`,
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) return;

        bulkDeleteBtn.disabled = true;
        let successCount = 0;
        let failCount = 0;
        for (const checkbox of selected) {
            const id = Number(checkbox.value || 0);
            if (!(id >= 1)) {
                failCount += 1;
                continue;
            }
            try {
                const { ok } = await deleteDocumentById(id);
                if (ok) successCount += 1;
                else failCount += 1;
            } catch (error) {
                console.error(error);
                failCount += 1;
            }
        }
        if (failCount === 0) {
            window.location.reload();
            return;
        }
        showAlert(
            docsPageAlert,
            `Deleted ${successCount}, failed ${failCount}. Refresh to see updates.`,
            "danger",
        );
        bulkDeleteBtn.disabled = false;
    });

    tableBody?.addEventListener("click", async (event) => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".document-edit-btn")) {
            openEditModal(row);
            window.bootstrap?.Modal?.getOrCreateInstance(modalElement)?.show();
            return;
        }

        if (event.target.closest(".document-delete-btn")) {
            const confirmed = await window.showConfirm({
                title: "Delete document?",
                description: "This will remove the document permanently.",
                choices: [
                    { label: "Cancel", variant: "secondary", value: false },
                    { label: "Delete", variant: "danger", value: true },
                ],
            });
            if (!confirmed) return;
            try {
                const { ok, data } = await deleteDocumentById(row.dataset.id);
                if (!ok) {
                    showAlert(docsPageAlert, data.error || "Failed to delete document.", "danger");
                    return;
                }
                window.location.reload();
            } catch (error) {
                console.error(error);
                showAlert(docsPageAlert, "Failed to delete document.", "danger");
            }
        }
    });

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(formAlert);
        if (!(vendorId >= 1)) {
            showAlert(formAlert, "Vendor is missing.", "danger");
            return;
        }

        const documentId = Number(idInput?.value || 0);
        const description = descriptionInput?.value?.trim() || "";
        const uploadedFile = fileInput?.files?.[0] || null;
        const isEdit = Number.isInteger(documentId) && documentId > 0;

        if (!isEdit && !uploadedFile) {
            showAlert(formAlert, "Please select a file.", "danger");
            return;
        }
        if (uploadedFile) {
            const lowerName = String(uploadedFile.name || "").toLowerCase();
            if (!lowerName.endsWith(".pdf") && uploadedFile.type !== "application/pdf") {
                showAlert(formAlert, "Only PDF files are allowed.", "danger");
                return;
            }
            const sizeCheck = window.validateUploadFiles?.(uploadedFile);
            if (sizeCheck && !sizeCheck.ok) {
                showAlert(formAlert, sizeCheck.error, "danger");
                return;
            }
        }

        if (submitButton) submitButton.disabled = true;
        if (fileInput) fileInput.disabled = true;
        if (descriptionInput) descriptionInput.disabled = true;

        const replacingFile = !!uploadedFile;
        if (replacingFile) setUploadProgress(0, "Uploading…");

        try {
            const body = new FormData();
            if (!isEdit) body.append("vendor_id", String(vendorId));
            if (uploadedFile) body.append("file", uploadedFile);
            body.append("description", description);

            let ok;
            let status;
            let data;

            if (replacingFile) {
                ({ ok, status, data } = await uploadWithProgress({
                    url: isEdit
                        ? `/api/gem-vendor-documents/${documentId}`
                        : "/api/gem-vendor-documents",
                    method: isEdit ? "PATCH" : "POST",
                    body,
                }));
            } else {
                const response = await fetch(`/api/gem-vendor-documents/${documentId}`, {
                    method: "PATCH",
                    credentials: "same-origin",
                    body,
                });
                data = await response.json().catch(() => ({}));
                ok = response.ok;
                status = response.status;
            }

            if (!ok) {
                hideUploadProgress();
                showAlert(
                    formAlert,
                    data.error ||
                        (isEdit
                            ? `Failed to update document (HTTP ${status}).`
                            : `Failed to upload document (HTTP ${status}).`),
                    "danger",
                );
                return;
            }
            if (replacingFile) setUploadProgress(100, "Done");
            const url = new URL(window.location.href);
            url.searchParams.set("tab", "documents");
            window.location.href = url.toString();
        } catch (error) {
            console.error(error);
            hideUploadProgress();
            showAlert(formAlert, "Failed to save document.", "danger");
        } finally {
            if (submitButton) submitButton.disabled = false;
            if (fileInput) fileInput.disabled = false;
            if (descriptionInput) descriptionInput.disabled = false;
        }
    });

    syncBulkBar();

    // ---------- Merge all documents into one PDF ----------

    const mergeModalElement = document.getElementById("documents-merge-modal");
    const mergeList = document.getElementById("documents-merge-list");
    const mergeAlert = document.getElementById("documents-merge-alert");
    const mergeConfirmBtn = document.getElementById("documents-merge-confirm-btn");
    const mergeOrder = Array.isArray(seed.documents) ? seed.documents.map((doc) => ({ ...doc })) : [];

    function escapeMergeText(value) {
        return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function moveMergeItem(fromIndex, toIndex) {
        if (toIndex < 0 || toIndex >= mergeOrder.length) return;
        const [item] = mergeOrder.splice(fromIndex, 1);
        mergeOrder.splice(toIndex, 0, item);
        renderMergeList();
    }

    function renderMergeList() {
        if (!mergeList) return;
        mergeList.innerHTML = mergeOrder
            .map((doc, index) => {
                const title = doc.description || doc.media_name || `Document ${doc.id}`;
                const subtitle = doc.description && doc.media_name ? doc.media_name : "";
                return `
                <li
                    class="list-group-item d-flex align-items-center gap-2"
                    draggable="true"
                    data-index="${index}"
                >
                    <span class="text-secondary user-select-none" aria-hidden="true">⋮⋮</span>
                    <div class="flex-grow-1 min-w-0">
                        <div class="fw-semibold text-truncate">${escapeMergeText(title)}</div>
                        ${
                            subtitle
                                ? `<div class="small text-secondary text-truncate">${escapeMergeText(subtitle)}</div>`
                                : ""
                        }
                    </div>
                    <div class="btn-group btn-group-sm" role="group" aria-label="Reorder">
                        <button type="button" class="btn btn-outline-secondary documents-merge-up" data-index="${index}" ${
                            index === 0 ? "disabled" : ""
                        } aria-label="Move up">↑</button>
                        <button type="button" class="btn btn-outline-secondary documents-merge-down" data-index="${index}" ${
                            index === mergeOrder.length - 1 ? "disabled" : ""
                        } aria-label="Move down">↓</button>
                    </div>
                </li>`;
            })
            .join("");
    }

    mergeModalElement?.addEventListener("show.bs.modal", () => {
        hideAlert(mergeAlert);
        renderMergeList();
    });

    let dragFromIndex = null;
    mergeList?.addEventListener("dragstart", (event) => {
        const row = event.target.closest("li[data-index]");
        if (!row) return;
        dragFromIndex = Number(row.dataset.index);
        event.dataTransfer.effectAllowed = "move";
        row.classList.add("opacity-50");
    });
    mergeList?.addEventListener("dragend", (event) => {
        event.target.closest("li[data-index]")?.classList.remove("opacity-50");
        dragFromIndex = null;
    });
    mergeList?.addEventListener("dragover", (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
    });
    mergeList?.addEventListener("drop", (event) => {
        event.preventDefault();
        const row = event.target.closest("li[data-index]");
        if (!row || dragFromIndex === null) return;
        const toIndex = Number(row.dataset.index);
        if (toIndex === dragFromIndex) return;
        moveMergeItem(dragFromIndex, toIndex);
        dragFromIndex = null;
    });
    mergeList?.addEventListener("click", (event) => {
        const upBtn = event.target.closest(".documents-merge-up");
        const downBtn = event.target.closest(".documents-merge-down");
        if (upBtn) {
            const index = Number(upBtn.dataset.index);
            moveMergeItem(index, index - 1);
            return;
        }
        if (downBtn) {
            const index = Number(downBtn.dataset.index);
            moveMergeItem(index, index + 1);
        }
    });

    mergeConfirmBtn?.addEventListener("click", async () => {
        hideAlert(mergeAlert);
        if (!(vendorId >= 1) || !mergeOrder.length) {
            showAlert(mergeAlert, "No documents to merge.", "danger");
            return;
        }

        mergeConfirmBtn.disabled = true;
        try {
            const response = await fetch("/api/gem-vendor-documents/merge", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json", Accept: "application/pdf" },
                body: JSON.stringify({
                    vendor_id: vendorId,
                    document_ids: mergeOrder.map((doc) => Number(doc.id)),
                }),
            });

            const contentType = String(response.headers.get("content-type") || "");
            if (!response.ok) {
                const data = contentType.includes("application/json")
                    ? await response.json().catch(() => ({}))
                    : {};
                showAlert(mergeAlert, data.error || "Failed to merge PDFs.", "danger");
                return;
            }

            const blob = await response.blob();
            const disposition = response.headers.get("content-disposition") || "";
            const match = /filename="([^"]+)"/i.exec(disposition);
            const fileName = match?.[1] || "vendor-documents.pdf";
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            bootstrap.Modal.getInstance(mergeModalElement)?.hide();
            showAlert(docsPageAlert, "Merged PDF downloaded.", "success");
        } catch (error) {
            console.error(error);
            showAlert(mergeAlert, "Failed to merge PDFs.", "danger");
        } finally {
            mergeConfirmBtn.disabled = false;
        }
    });
})();
