(() => {
    const detail = document.getElementById("gem-tender-detail");
    const alertElement = document.getElementById("gem-tender-alert");
    const stageSelect = document.getElementById("gem-tender-stage");
    const tenderCategoryFilter = document.getElementById("gem-tender-category");
    const tenderCategoryMax = Number(tenderCategoryFilter?.dataset.max || 10);
    const tenderProductCheckbox = document.getElementById("gem-tender-is-product");
    const tenderServiceCheckbox = document.getElementById("gem-tender-is-service");
    const eligibilityFieldset = document.getElementById("gem-tender-eligibility");
    const prioritySelect = document.getElementById("gem-tender-priority");
    const reasonModalElement = document.getElementById("gem-tender-eligibility-reason-modal");
    const reasonForm = document.getElementById("gem-tender-eligibility-reason-form");
    const reasonTitle = document.getElementById("gem-tender-eligibility-reason-title");
    const reasonHelp = document.getElementById("gem-tender-eligibility-reason-help");
    const reasonAlert = document.getElementById("gem-tender-eligibility-reason-alert");
    const reasonText = document.getElementById("gem-tender-eligibility-reason-text");
    const reasonSubmit = document.getElementById("gem-tender-eligibility-reason-submit");
    const unlockButton = document.getElementById("gem-tender-unlock-btn");
    const lockButton = document.getElementById("gem-tender-lock-btn");
    const assigneeSelect = document.querySelector("select#gem-tender-assignee");
    const assignMeButton = document.getElementById("gem-tender-assign-me-btn");
    const vendorsFilter = document.getElementById("gem-tender-vendors");
    const vendorsMenu = document.getElementById("gem-tender-vendors-menu");
    const quoteInput = document.getElementById("gem-tender-quote");
    const buyerPhoneInput = document.getElementById("gem-tender-buyer-phone");
    const buyerPhoneSaveButton = document.getElementById("gem-tender-buyer-phone-save-btn");
    let vendorsCatalog = [];
    try {
        const catalogEl = document.getElementById("gem-vendors-catalog");
        vendorsCatalog = catalogEl ? JSON.parse(catalogEl.textContent || "[]") : [];
    } catch {
        vendorsCatalog = [];
    }
    const quoteSaveButton = document.getElementById("gem-tender-quote-save-btn");
    const fileModalElement = document.getElementById("gem-tender-file-modal");
    const fileForm = document.getElementById("gem-tender-file-form");
    const fileFilesInput = document.getElementById("gem-tender-file-files");
    const fileCount = document.getElementById("gem-tender-file-count");
    const fileAlert = document.getElementById("gem-tender-file-alert");
    const fileSubmitButton = document.getElementById("gem-tender-file-submit-btn");
    const commentForm = document.getElementById("gem-tender-comment-form");
    const commentText = document.getElementById("gem-tender-comment-text");
    const commentFile = document.getElementById("gem-tender-comment-file");
    const commentSubmitButton = document.getElementById("gem-tender-comment-submit-btn");
    const commentsList = document.getElementById("gem-tender-comments-list");
    const commentsEmpty = document.getElementById("gem-tender-comments-empty");
    const editModalElement = document.getElementById("gem-tender-comment-edit-modal");
    const editForm = document.getElementById("gem-tender-comment-edit-form");
    const editAlert = document.getElementById("gem-tender-comment-edit-alert");
    const editIdInput = document.getElementById("gem-tender-comment-edit-id");
    const editTextInput = document.getElementById("gem-tender-comment-edit-text");
    const editSaveButton = document.getElementById("gem-tender-comment-edit-save-btn");

    if (!detail) return;

    const tenderId = Number(detail.dataset.id || 0);
    const currentUserId = Number(detail.dataset.currentUserId || 0);
    const isSuperAdmin = detail.dataset.superAdmin === "1";
    const minFilingDocuments = Number(detail.dataset.minFilingDocuments || 2);
    const ELIGIBILITY_CONFIRM = {
        ineligible: {
            title: "Mark as not eligible?",
            description:
                "This locks the tender as \"Not eligible\" and clears its stage. Only a super admin can unlock it.",
        },
        out_of_scope: {
            title: "Mark as out of scope?",
            description:
                "This locks the tender as \"Out of scope\" and clears its stage. Only a super admin can unlock it.",
        },
    };

    async function patchTender(payload) {
        const response = await fetch(`/api/gem-tenders/${tenderId}`, {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));
        return { response, data };
    }

    const saveBar = document.getElementById("gem-tender-save-bar");
    const saveBarText = document.getElementById("gem-tender-save-bar-text");
    const saveButton = document.getElementById("gem-tender-save-btn");
    const discardButton = document.getElementById("gem-tender-discard-btn");

    // After a successful PATCH we reload on purpose; skip the unsaved-changes prompt.
    let allowReload = false;
    let pendingEligibilityComment = null;

    /** Every change re-renders server-side so controls always match the stored state. */
    async function applyPatch(payload) {
        try {
            const { response, data } = await patchTender(payload);
            if (!response.ok) {
                showAlert(alertElement, data.error || "Failed to update tender.", "danger");
                if (data.gemTender) {
                    allowReload = true;
                    pendingEligibilityComment = null;
                    window.setTimeout(() => window.location.reload(), 900);
                }
                return false;
            }
            allowReload = true;
            pendingEligibilityComment = null;
            window.location.reload();
            return true;
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to update tender.", "danger");
            return false;
        }
    }

    function selectedEligibility() {
        const checked = eligibilityFieldset?.querySelector('input[name="gem-tender-eligibility"]:checked');
        return checked ? checked.value : "";
    }

    function setEligibilityChecked(value) {
        if (!eligibilityFieldset) return;
        for (const input of eligibilityFieldset.querySelectorAll("input")) {
            input.checked = input.value === value;
        }
    }

    function selectedCategoryIds() {
        if (!tenderCategoryFilter) return [];
        const selected = new Set(
            [...tenderCategoryFilter.querySelectorAll(".gem-tender-category-option:checked")]
                .map((input) => String(input.value))
                .filter(Boolean),
        );
        const ordered = [];
        for (const id of baseline.tenderCategoryIds) {
            if (selected.has(String(id))) ordered.push(String(id));
        }
        for (const id of selected) {
            if (!ordered.includes(id)) ordered.push(id);
        }
        return ordered;
    }

    function selectedCategoryLabels() {
        if (!tenderCategoryFilter) return [];
        const selected = new Set(selectedCategoryIds());
        return [...tenderCategoryFilter.querySelectorAll(".gem-tender-category-option:checked")]
            .filter((input) => selected.has(String(input.value)))
            .map((input) => input.dataset.label || input.value)
            .filter(Boolean);
    }

    function updateCategoriesLabel() {
        if (!tenderCategoryFilter) return;
        const labelEl = tenderCategoryFilter.querySelector(".gem-multi-filter-label");
        if (!labelEl) return;
        const emptyLabel = tenderCategoryFilter.dataset.emptyLabel || "No category";
        const labels = selectedCategoryLabels();
        if (!labels.length) {
            labelEl.textContent = emptyLabel;
            return;
        }
        if (labels.length <= 2) {
            labelEl.textContent = labels.join(", ");
            return;
        }
        labelEl.textContent = `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
    }

    function setSelectedCategoryIds(ids) {
        if (!tenderCategoryFilter) return;
        const wanted = new Set((ids || []).map(String));
        for (const input of tenderCategoryFilter.querySelectorAll(".gem-tender-category-option")) {
            input.checked = wanted.has(String(input.value));
        }
        updateCategoriesLabel();
    }

    function selectedVendorIds() {
        if (!vendorsFilter) return [];
        return [...vendorsFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => String(input.value))
            .filter(Boolean)
            .sort();
    }

    function selectedVendorLabels() {
        if (!vendorsFilter) return [];
        return [...vendorsFilter.querySelectorAll(".gem-multi-filter-option:checked")]
            .map((input) => input.dataset.label || input.value)
            .filter(Boolean);
    }

    function updateVendorsLabel() {
        if (!vendorsFilter) return;
        const labelEl = vendorsFilter.querySelector(".gem-multi-filter-label");
        if (!labelEl) return;
        const emptyLabel = vendorsFilter.dataset.emptyLabel || "Select vendors…";
        const labels = selectedVendorLabels();
        if (!labels.length) {
            labelEl.textContent = emptyLabel;
            return;
        }
        if (labels.length <= 2) {
            labelEl.textContent = labels.join(", ");
            return;
        }
        labelEl.textContent = `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
    }

    function setSelectedVendorIds(ids) {
        const wanted = new Set((ids || []).map(String));
        if (!vendorsFilter) return;
        for (const input of vendorsFilter.querySelectorAll(".gem-multi-filter-option")) {
            input.checked = wanted.has(String(input.value));
        }
        updateVendorsLabel();
    }

    function renderVendorOptions(categoryIds, keepSelectedIds) {
        if (!vendorsMenu) return;
        const selectedCategories = new Set(
            (Array.isArray(categoryIds) ? categoryIds : [categoryIds])
                .map(Number)
                .filter((id) => id >= 1),
        );
        const keep = new Set((keepSelectedIds || []).map(String));
        const options = vendorsCatalog.filter((vendor) => {
            if (!selectedCategories.size) return false;
            const mapped = (vendor.category_ids || []).map(Number);
            if (!mapped.some((id) => selectedCategories.has(id))) return false;
            const isActive = vendor.active === undefined || vendor.active === null
                ? true
                : !!vendor.active;
            // Keep already-selected inactive vendors visible so they can be cleared.
            return isActive || keep.has(String(vendor.id));
        });
        vendorsMenu.innerHTML = "";
        if (!options.length) {
            const empty = document.createElement("div");
            empty.className = "small text-secondary px-1";
            empty.id = "gem-tender-vendors-empty";
            empty.textContent = selectedCategories.size
                ? "No active vendors for these categories."
                : "Set a category before choosing vendors.";
            vendorsMenu.appendChild(empty);
            updateVendorsLabel();
            return;
        }
        for (const vendor of options) {
            const wrap = document.createElement("div");
            wrap.className = "form-check";
            const input = document.createElement("input");
            input.className = "form-check-input gem-multi-filter-option";
            input.type = "checkbox";
            input.value = String(vendor.id);
            input.id = `gem-tender-vendor-${vendor.id}`;
            input.dataset.label = vendor.name || "";
            input.checked = keep.has(String(vendor.id));
            const label = document.createElement("label");
            label.className = "form-check-label";
            label.htmlFor = input.id;
            label.textContent = vendor.name || `Vendor #${vendor.id}`;
            wrap.appendChild(input);
            wrap.appendChild(label);
            vendorsMenu.appendChild(wrap);
        }
        updateVendorsLabel();
    }

    const baseline = {
        assigneeUserId: detail.dataset.assigneeUserId || "",
        tenderCategoryIds: String(detail.dataset.tenderCategoryIds || detail.dataset.tenderCategoryId || "")
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
        isProduct: detail.dataset.isProduct === "1",
        isService: detail.dataset.isService === "1",
        eligibility: detail.dataset.eligibility || "",
        priority: detail.dataset.priority || "p5",
        stage: detail.dataset.stage || "",
        vendorIds: String(detail.dataset.vendorIds || "")
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean)
            .sort(),
    };

    function currentDraft() {
        return {
            assigneeUserId: assigneeSelect ? assigneeSelect.value : baseline.assigneeUserId,
            tenderCategoryIds: tenderCategoryFilter ? selectedCategoryIds() : baseline.tenderCategoryIds,
            isProduct: tenderProductCheckbox ? tenderProductCheckbox.checked : baseline.isProduct,
            isService: tenderServiceCheckbox ? tenderServiceCheckbox.checked : baseline.isService,
            eligibility: eligibilityFieldset ? selectedEligibility() : baseline.eligibility,
            priority: prioritySelect ? prioritySelect.value : baseline.priority,
            stage: stageSelect ? stageSelect.value : baseline.stage,
            vendorIds: vendorsFilter ? selectedVendorIds() : baseline.vendorIds,
        };
    }

    function vendorIdsEqual(a, b) {
        const left = (a || []).map(String);
        const right = (b || []).map(String);
        if (left.length !== right.length) return false;
        return left.every((id, index) => id === right[index]);
    }

    function isDirty() {
        const draft = currentDraft();
        return (
            draft.assigneeUserId !== baseline.assigneeUserId ||
            !vendorIdsEqual(draft.tenderCategoryIds, baseline.tenderCategoryIds) ||
            draft.isProduct !== baseline.isProduct ||
            draft.isService !== baseline.isService ||
            draft.eligibility !== baseline.eligibility ||
            draft.priority !== baseline.priority ||
            draft.stage !== baseline.stage ||
            !vendorIdsEqual(draft.vendorIds, baseline.vendorIds) ||
            !!pendingEligibilityComment
        );
    }

    function syncSaveBar() {
        const dirty = isDirty();
        saveBar?.classList.toggle("d-none", !dirty);
        if (saveBarText) {
            saveBarText.textContent = dirty
                ? "You have unsaved changes."
                : "All changes saved.";
        }
        if (saveButton) saveButton.disabled = !dirty;
        if (discardButton) discardButton.disabled = !dirty;
        if (prioritySelect) {
            prioritySelect.classList.toggle("gem-tender-priority-p1", prioritySelect.value === "p1");
        }
    }

    function restoreBaseline() {
        if (assigneeSelect) assigneeSelect.value = baseline.assigneeUserId;
        if (tenderCategoryFilter) setSelectedCategoryIds(baseline.tenderCategoryIds);
        if (tenderProductCheckbox) tenderProductCheckbox.checked = baseline.isProduct;
        if (tenderServiceCheckbox) tenderServiceCheckbox.checked = baseline.isService;
        setEligibilityChecked(baseline.eligibility);
        if (prioritySelect) prioritySelect.value = baseline.priority;
        if (stageSelect) stageSelect.value = baseline.stage;
        if (vendorsFilter) {
            renderVendorOptions(baseline.tenderCategoryIds, baseline.vendorIds);
        }
        pendingEligibilityComment = null;
        syncSaveBar();
    }

    function buildSavePayload() {
        const draft = currentDraft();
        const payload = {};
        if (draft.assigneeUserId !== baseline.assigneeUserId) {
            payload.assignee_user_id = draft.assigneeUserId ? Number(draft.assigneeUserId) : null;
        }
        if (!vendorIdsEqual(draft.tenderCategoryIds, baseline.tenderCategoryIds)) {
            payload.tender_category_ids = draft.tenderCategoryIds
                .map(Number)
                .filter((id) => id >= 1);
        }
        if (draft.isProduct !== baseline.isProduct) {
            payload.is_product = draft.isProduct;
        }
        if (draft.isService !== baseline.isService) {
            payload.is_service = draft.isService;
        }
        if (draft.eligibility !== baseline.eligibility) {
            payload.eligibility = draft.eligibility;
            if (pendingEligibilityComment) payload.comment = pendingEligibilityComment;
        }
        if (draft.priority !== baseline.priority) {
            payload.priority = draft.priority;
        }
        // Stage only applies while the tender stays / becomes eligible (or probably eligible / in scope).
        const workable = (choice) =>
            choice === "eligible" || choice === "probably_eligible" || choice === "in_scope";
        const nextEligible =
            workable(draft.eligibility) ||
            (!draft.eligibility && workable(baseline.eligibility));
        if (draft.stage !== baseline.stage && draft.stage !== "filed" && nextEligible) {
            payload.stage = draft.stage;
        }
        if (
            vendorsFilter &&
            nextEligible &&
            !vendorIdsEqual(draft.vendorIds, baseline.vendorIds)
        ) {
            payload.vendor_ids = draft.vendorIds.map(Number).filter((id) => id >= 1);
        }
        return payload;
    }

    unlockButton?.addEventListener("click", async () => {
        if (!isSuperAdmin) return;
        const confirmed = await window.showConfirm({
            title: "Unlock tender?",
            description:
                "This removes the lock only. Stage, assignee, category and eligibility stay as they are. Unsaved field edits on this page are discarded.",
            choices: [
                { label: "Cancel", value: false, variant: "outline-secondary" },
                { label: "Unlock", value: true, variant: "primary" },
            ],
        });
        if (!confirmed) return;
        unlockButton.disabled = true;
        if (!(await applyPatch({ locked: false }))) unlockButton.disabled = false;
    });

    lockButton?.addEventListener("click", async () => {
        if (!isSuperAdmin) return;
        const confirmed = await window.showConfirm({
            title: "Lock tender again?",
            description: `This locks the tender as "${lockButton.dataset.lockMessage}". Unsaved field edits on this page are discarded.`,
            choices: [
                { label: "Cancel", value: false, variant: "outline-secondary" },
                { label: "Lock", value: true, variant: "primary" },
            ],
        });
        if (!confirmed) return;
        lockButton.disabled = true;
        if (!(await applyPatch({ locked: true }))) lockButton.disabled = false;
    });

    assignMeButton?.addEventListener("click", async () => {
        assignMeButton.disabled = true;
        if (!(await applyPatch({ assign_to_me: true }))) assignMeButton.disabled = false;
    });

    assigneeSelect?.addEventListener("change", async () => {
        const previous = baseline.assigneeUserId;
        const rawValue = assigneeSelect.value;
        if (!rawValue && previous) {
            const confirmed = await window.showConfirm({
                title: "Unassign tender?",
                description:
                    "Unassigning clears the eligibility choice and the stage when you save.",
                choices: [
                    { label: "Cancel", value: false, variant: "outline-secondary" },
                    { label: "Continue", value: true, variant: "danger" },
                ],
            });
            if (!confirmed) {
                assigneeSelect.value = previous;
                syncSaveBar();
                return;
            }
        }
        syncSaveBar();
    });

    tenderCategoryFilter?.addEventListener("change", (event) => {
        if (!event.target?.classList?.contains("gem-tender-category-option")) return;
        const selected = selectedCategoryIds();
        if (selected.length > tenderCategoryMax) {
            event.target.checked = false;
            updateCategoriesLabel();
            showAlert(alertElement, `Select at most ${tenderCategoryMax} categories.`);
            return;
        }
        updateCategoriesLabel();
        if (vendorsFilter) {
            const selectedSet = new Set(selected.map(Number));
            const keep = selectedVendorIds().filter((id) => {
                const vendor = vendorsCatalog.find(
                    (row) => String(row.id) === String(id),
                );
                return (vendor?.category_ids || [])
                    .map(Number)
                    .some((categoryId) => selectedSet.has(categoryId));
            });
            renderVendorOptions(selected, keep);
        }
        syncSaveBar();
    });

    updateCategoriesLabel();
    if (vendorsFilter) {
        renderVendorOptions(baseline.tenderCategoryIds, baseline.vendorIds);
    }

    vendorsFilter?.addEventListener("change", (event) => {
        if (event.target?.classList?.contains("gem-multi-filter-option")) {
            updateVendorsLabel();
            syncSaveBar();
        }
    });

    function askEligibilityReason(eligibility) {
        const confirmText = ELIGIBILITY_CONFIRM[eligibility];
        if (!confirmText || !reasonModalElement || !window.bootstrap?.Modal) {
            return Promise.resolve(null);
        }
        return new Promise((resolve) => {
            if (reasonTitle) reasonTitle.textContent = confirmText.title;
            if (reasonHelp) reasonHelp.textContent = confirmText.description;
            if (reasonText) reasonText.value = "";
            if (reasonAlert) {
                reasonAlert.textContent = "";
                reasonAlert.classList.add("d-none");
            }
            if (reasonSubmit) reasonSubmit.disabled = true;
            const modal = window.bootstrap.Modal.getOrCreateInstance(reasonModalElement);
            let settled = false;
            const finish = (value) => {
                if (settled) return;
                settled = true;
                modal.hide();
                resolve(value);
            };
            const onInput = () => {
                if (reasonSubmit) reasonSubmit.disabled = !(reasonText?.value || "").trim();
            };
            const onSubmit = (event) => {
                event.preventDefault();
                const comment = (reasonText?.value || "").trim();
                if (!comment) {
                    if (reasonAlert) {
                        reasonAlert.textContent = "A reason is required.";
                        reasonAlert.classList.remove("d-none");
                    }
                    return;
                }
                cleanup();
                finish(comment);
            };
            const onHidden = () => {
                cleanup();
                if (!settled) finish(null);
            };
            const cleanup = () => {
                reasonForm?.removeEventListener("submit", onSubmit);
                reasonText?.removeEventListener("input", onInput);
                reasonModalElement.removeEventListener("hidden.bs.modal", onHidden);
            };
            reasonForm?.addEventListener("submit", onSubmit);
            reasonText?.addEventListener("input", onInput);
            reasonModalElement.addEventListener("hidden.bs.modal", onHidden);
            modal.show();
            window.setTimeout(() => reasonText?.focus(), 200);
        });
    }

    if (eligibilityFieldset) {
        eligibilityFieldset.dataset.draftEligibility = baseline.eligibility;
    }

    eligibilityFieldset?.addEventListener("change", async (event) => {
        const radio = event.target.closest('input[name="gem-tender-eligibility"]');
        if (!radio) return;
        const previous = eligibilityFieldset.dataset.draftEligibility || baseline.eligibility;
        const eligibility = radio.value;

        if (ELIGIBILITY_CONFIRM[eligibility]) {
            const comment = await askEligibilityReason(eligibility);
            if (!comment) {
                setEligibilityChecked(previous);
                syncSaveBar();
                return;
            }
            pendingEligibilityComment = comment;
        } else {
            pendingEligibilityComment = null;
        }
        eligibilityFieldset.dataset.draftEligibility = eligibility;
        syncSaveBar();
    });

    prioritySelect?.addEventListener("change", () => {
        syncSaveBar();
    });

    tenderProductCheckbox?.addEventListener("change", () => {
        syncSaveBar();
    });
    tenderServiceCheckbox?.addEventListener("change", () => {
        syncSaveBar();
    });

    stageSelect?.addEventListener("change", () => {
        const previous = stageSelect.dataset.draftStage || baseline.stage;
        const stage = stageSelect.value;
        if (stage === "filed") {
            stageSelect.value = previous;
            stageSelect.dataset.draftStage = previous;
            syncSaveBar();
            if (isDirty()) {
                showAlert(
                    alertElement,
                    "Save or discard your other changes before filing this tender.",
                    "warning",
                );
                return;
            }
            if (fileModalElement) {
                window.bootstrap.Modal.getOrCreateInstance(fileModalElement).show();
            }
            return;
        }
        stageSelect.dataset.draftStage = stage;
        syncSaveBar();
    });
    if (stageSelect) stageSelect.dataset.draftStage = baseline.stage;

    discardButton?.addEventListener("click", () => {
        restoreBaseline();
        if (eligibilityFieldset) eligibilityFieldset.dataset.draftEligibility = baseline.eligibility;
        if (stageSelect) stageSelect.dataset.draftStage = baseline.stage;
        showAlert(alertElement, "Changes discarded.", "secondary");
    });

    saveButton?.addEventListener("click", async () => {
        if (!isDirty()) return;
        const payload = buildSavePayload();
        if (!Object.keys(payload).length) {
            restoreBaseline();
            return;
        }
        if (
            payload.eligibility &&
            ELIGIBILITY_CONFIRM[payload.eligibility] &&
            !String(payload.comment || "").trim()
        ) {
            showAlert(
                alertElement,
                "A reason comment is required for Not eligible / Out of scope.",
                "danger",
            );
            return;
        }
        saveButton.disabled = true;
        if (discardButton) discardButton.disabled = true;
        if (!(await applyPatch(payload))) {
            syncSaveBar();
        }
    });

    window.addEventListener("beforeunload", (event) => {
        if (allowReload || !isDirty()) return;
        event.preventDefault();
        event.returnValue = "";
    });

    if (vendorsFilter) {
        updateVendorsLabel();
    }
    syncSaveBar();


    function selectedFilingFiles() {
        return Array.from(fileFilesInput?.files || []);
    }

    fileFilesInput?.addEventListener("change", () => {
        fileAlert?.classList.add("d-none");
        const count = selectedFilingFiles().length;
        if (fileCount) {
            fileCount.textContent = count
                ? `${count} file(s) selected${count < minFilingDocuments ? ` — at least ${minFilingDocuments} required` : ""}.`
                : "No files selected.";
        }
        if (fileSubmitButton) fileSubmitButton.disabled = count < minFilingDocuments;
    });

    fileModalElement?.addEventListener("hidden.bs.modal", () => {
        fileForm?.reset();
        fileAlert?.classList.add("d-none");
        if (fileCount) fileCount.textContent = "No files selected.";
        if (fileSubmitButton) fileSubmitButton.disabled = true;
    });

    fileForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const files = selectedFilingFiles();
        if (files.length < minFilingDocuments) {
            showAlert(fileAlert, `Select at least ${minFilingDocuments} documents.`, "danger");
            return;
        }
        const sizeCheck = window.validateUploadFiles?.(files);
        if (sizeCheck && !sizeCheck.ok) {
            showAlert(fileAlert, sizeCheck.error, "danger");
            return;
        }

        if (fileSubmitButton) fileSubmitButton.disabled = true;
        if (fileFilesInput) fileFilesInput.disabled = true;
        try {
            const body = new FormData();
            for (const file of files) body.append("files", file);
            const response = await fetch(`/api/gem-tenders/${tenderId}/file`, {
                method: "POST",
                credentials: "same-origin",
                body,
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(fileAlert, data.error || "Failed to file tender.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(fileAlert, "Failed to file tender.", "danger");
        } finally {
            if (fileSubmitButton) fileSubmitButton.disabled = selectedFilingFiles().length < minFilingDocuments;
            if (fileFilesInput) fileFilesInput.disabled = false;
        }
    });

    quoteSaveButton?.addEventListener("click", async () => {
        quoteSaveButton.disabled = true;
        const quote = quoteInput?.value || "";
        if (!(await applyPatch({ quote }))) quoteSaveButton.disabled = false;
    });

    buyerPhoneSaveButton?.addEventListener("click", async () => {
        buyerPhoneSaveButton.disabled = true;
        const buyer_phone = String(buyerPhoneInput?.value || "").trim();
        if (!(await applyPatch({ buyer_phone }))) buyerPhoneSaveButton.disabled = false;
    });

    function decodeComment(value) {
        try {
            return decodeURIComponent(value || "");
        } catch (error) {
            return value || "";
        }
    }

    function refreshCommentsEmpty() {
        const hasComments = !!commentsList?.querySelector("li");
        commentsEmpty?.classList.toggle("d-none", hasComments);
    }

    commentForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const comment = (commentText?.value || "").trim();
        if (!comment) return;

        const uploadedFile = commentFile?.files?.[0];
        if (uploadedFile) {
            const sizeCheck = window.validateUploadFiles?.(uploadedFile);
            if (sizeCheck && !sizeCheck.ok) {
                showAlert(alertElement, sizeCheck.error, "danger");
                return;
            }
        }

        if (commentSubmitButton) commentSubmitButton.disabled = true;
        if (commentFile) commentFile.disabled = true;
        try {
            const body = new FormData();
            body.append("gem_tender_id", String(tenderId));
            body.append("comment", comment);
            if (uploadedFile) {
                body.append("file", uploadedFile);
            }

            const response = await fetch("/api/gem-tender-comments", {
                method: "POST",
                credentials: "same-origin",
                body,
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(alertElement, data.error || "Failed to add comment.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to add comment.", "danger");
        } finally {
            if (commentSubmitButton) commentSubmitButton.disabled = false;
            if (commentFile) commentFile.disabled = false;
        }
    });

    commentsList?.addEventListener("click", async (event) => {
        const editButton = event.target.closest(".gem-tender-comment-edit-btn");
        if (editButton) {
            const row = editButton.closest("li[data-id]");
            if (!row || Number(row.dataset.userId) !== currentUserId) return;
            hideAlert(editAlert);
            if (editIdInput) editIdInput.value = row.dataset.id || "";
            if (editTextInput) editTextInput.value = decodeComment(row.dataset.comment);
            window.bootstrap.Modal.getOrCreateInstance(editModalElement).show();
            return;
        }

        const deleteButton = event.target.closest(".gem-tender-comment-delete-btn");
        if (!deleteButton) return;

        const row = deleteButton.closest("li[data-id]");
        const commentId = Number(row?.dataset.id || 0);
        if (!commentId || Number(row.dataset.userId) !== currentUserId) return;

        const confirmed = await window.showConfirm({
            title: "Delete comment?",
            description: "This comment will be removed.",
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) return;

        deleteButton.disabled = true;
        try {
            const response = await fetch(`/api/gem-tender-comments/${commentId}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(alertElement, data.error || "Failed to delete comment.", "danger");
                deleteButton.disabled = false;
                return;
            }
            row.remove();
            refreshCommentsEmpty();
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to delete comment.", "danger");
            deleteButton.disabled = false;
        }
    });

    editForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const commentId = Number(editIdInput?.value || 0);
        const comment = (editTextInput?.value || "").trim();
        if (!commentId || !comment) return;

        if (editSaveButton) editSaveButton.disabled = true;
        hideAlert(editAlert);
        try {
            const response = await fetch(`/api/gem-tender-comments/${commentId}`, {
                method: "PATCH",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ comment }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(editAlert, data.error || "Failed to update comment.", "danger");
                return;
            }
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(editAlert, "Failed to update comment.", "danger");
        } finally {
            if (editSaveButton) editSaveButton.disabled = false;
        }
    });

    const canManageDocuments = detail.dataset.canManageDocuments === "1";
    const documentsForm = document.getElementById("gem-tender-documents-form");
    const documentsFormAlert = document.getElementById("gem-tender-documents-form-alert");
    const documentsFilesInput = document.getElementById("gem-tender-documents-files");
    const documentsNameList = document.getElementById("gem-tender-documents-name-list");
    const documentsNameFields = document.getElementById("gem-tender-documents-name-fields");
    const documentsSubmitBtn = document.getElementById("gem-tender-documents-submit-btn");
    const documentsTableBody = document.getElementById("gem-tender-documents-tbody");
    const documentsEmpty = document.getElementById("gem-tender-documents-empty");
    const documentsTableWrap = document.getElementById("gem-tender-documents-table-wrap");
    const documentsModalEl = document.getElementById("gem-tender-documents-modal");
    const documentsProgressWrap = document.getElementById("gem-tender-documents-upload-progress");
    const documentsProgressBar = document.getElementById("gem-tender-documents-upload-bar");
    const documentsProgressHost = document.getElementById("gem-tender-documents-upload-progressbar");
    const documentsProgressStatus = document.getElementById("gem-tender-documents-upload-status");
    const documentsProgressPercent = document.getElementById("gem-tender-documents-upload-percent");

    function showDocumentsFormAlert(message, type) {
        if (!documentsFormAlert) return;
        documentsFormAlert.textContent = message;
        documentsFormAlert.className = `alert alert-${type}`;
        documentsFormAlert.classList.remove("d-none");
    }

    function hideDocumentsFormAlert() {
        if (!documentsFormAlert) return;
        documentsFormAlert.classList.add("d-none");
        documentsFormAlert.textContent = "";
    }

    function setDocumentsUploadProgress(percent, statusText) {
        const value = Math.max(0, Math.min(100, Math.round(percent)));
        documentsProgressWrap?.classList.remove("d-none");
        if (documentsProgressBar) documentsProgressBar.style.width = `${value}%`;
        if (documentsProgressHost) {
            documentsProgressHost.setAttribute("aria-valuenow", String(value));
        }
        if (documentsProgressPercent) documentsProgressPercent.textContent = `${value}%`;
        if (documentsProgressStatus && statusText) {
            documentsProgressStatus.textContent = statusText;
        }
    }

    function hideDocumentsUploadProgress() {
        documentsProgressWrap?.classList.add("d-none");
        if (documentsProgressBar) documentsProgressBar.style.width = "0%";
        if (documentsProgressHost) documentsProgressHost.setAttribute("aria-valuenow", "0");
        if (documentsProgressPercent) documentsProgressPercent.textContent = "0%";
        if (documentsProgressStatus) documentsProgressStatus.textContent = "Uploading…";
    }

    function selectedDocumentFiles() {
        return Array.from(documentsFilesInput?.files || []);
    }

    function renderDocumentNameFields() {
        if (!documentsNameFields || !documentsNameList) return;
        const files = selectedDocumentFiles();
        documentsNameFields.replaceChildren();

        if (!files.length) {
            documentsNameList.classList.add("d-none");
            if (documentsSubmitBtn) documentsSubmitBtn.disabled = true;
            return;
        }

        documentsNameList.classList.remove("d-none");
        files.forEach((file, index) => {
            const wrap = document.createElement("div");
            const label = document.createElement("label");
            label.className = "form-label small mb-1";
            label.setAttribute("for", `gem-tender-document-name-${index}`);
            label.textContent = file.name || `File ${index + 1}`;

            const input = document.createElement("input");
            input.type = "text";
            input.className = "form-control form-control-sm gem-tender-document-name-input";
            input.id = `gem-tender-document-name-${index}`;
            input.maxLength = 128;
            input.required = true;
            input.value = String(file.name || "").slice(0, 128);
            input.dataset.index = String(index);

            wrap.appendChild(label);
            wrap.appendChild(input);
            documentsNameFields.appendChild(wrap);
        });

        if (documentsSubmitBtn) documentsSubmitBtn.disabled = false;
    }

    function collectDocumentNames() {
        return Array.from(
            documentsNameFields?.querySelectorAll(".gem-tender-document-name-input") || [],
        ).map((input) => String(input.value || "").trim());
    }

    async function uploadTenderDocument({ file, name }) {
        const body = new FormData();
        body.append("gem_tender_id", String(tenderId));
        body.append("name", name);
        body.append("file", file);

        const response = await fetch("/api/gem-tender-documents", {
            method: "POST",
            credentials: "same-origin",
            body,
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, data };
    }

    documentsFilesInput?.addEventListener("change", () => {
        hideDocumentsFormAlert();
        hideDocumentsUploadProgress();
        renderDocumentNameFields();
    });

    documentsModalEl?.addEventListener("hidden.bs.modal", () => {
        documentsForm?.reset();
        hideDocumentsFormAlert();
        hideDocumentsUploadProgress();
        renderDocumentNameFields();
    });

    documentsForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!canManageDocuments) return;

        const files = selectedDocumentFiles();
        const names = collectDocumentNames();
        hideDocumentsFormAlert();

        if (!files.length) {
            showDocumentsFormAlert("Select at least one file.", "danger");
            return;
        }

        if (names.length !== files.length || names.some((name) => !name)) {
            showDocumentsFormAlert("Enter a visible name for every file.", "danger");
            return;
        }

        const sizeCheck = window.validateUploadFiles?.(files);
        if (sizeCheck && !sizeCheck.ok) {
            showDocumentsFormAlert(sizeCheck.error, "danger");
            return;
        }

        if (documentsSubmitBtn) documentsSubmitBtn.disabled = true;
        if (documentsFilesInput) documentsFilesInput.disabled = true;
        for (const input of documentsNameFields?.querySelectorAll("input") || []) {
            input.disabled = true;
        }

        let successCount = 0;
        let failCount = 0;
        const failures = [];

        for (let index = 0; index < files.length; index += 1) {
            const file = files[index];
            const name = names[index];
            const overall = ((index) / files.length) * 100;
            setDocumentsUploadProgress(
                overall,
                `Uploading ${index + 1} of ${files.length}: ${file.name}`,
            );
            try {
                const { ok, data } = await uploadTenderDocument({ file, name });
                if (ok) {
                    successCount += 1;
                } else {
                    failCount += 1;
                    failures.push(data.error || file.name || `File ${index + 1}`);
                }
            } catch (error) {
                console.error(error);
                failCount += 1;
                failures.push(file.name || `File ${index + 1}`);
            }
        }

        setDocumentsUploadProgress(100, "Done");

        if (failCount === 0) {
            window.location.reload();
            return;
        }

        showDocumentsFormAlert(
            `Uploaded ${successCount}, failed ${failCount}. ${failures.slice(0, 3).join("; ")}`,
            successCount ? "warning" : "danger",
        );

        if (successCount > 0) {
            setTimeout(() => window.location.reload(), 1500);
            return;
        }

        if (documentsSubmitBtn) documentsSubmitBtn.disabled = false;
        if (documentsFilesInput) documentsFilesInput.disabled = false;
        for (const input of documentsNameFields?.querySelectorAll("input") || []) {
            input.disabled = false;
        }
    });

    documentsTableBody?.addEventListener("click", async (event) => {
        if (!canManageDocuments) return;
        const deleteBtn = event.target.closest(".gem-tender-document-delete-btn");
        if (!deleteBtn) return;

        const row = deleteBtn.closest("tr[data-id]");
        const documentId = Number(row?.dataset.id || 0);
        if (!(documentId >= 1)) return;

        const confirmed = await window.showConfirm({
            title: "Delete document?",
            description: "This will remove the document from this tender permanently.",
            choices: [
                { label: "Cancel", variant: "secondary", value: false },
                { label: "Delete", variant: "danger", value: true },
            ],
        });
        if (!confirmed) return;

        deleteBtn.disabled = true;
        try {
            const response = await fetch(`/api/gem-tender-documents/${documentId}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(alertElement, data.error || "Failed to delete document.", "danger");
                deleteBtn.disabled = false;
                return;
            }
            row.remove();
            const remaining = documentsTableBody.querySelectorAll("tr[data-id]").length;
            documentsEmpty?.classList.toggle("d-none", remaining > 0);
            documentsTableWrap?.classList.toggle("d-none", remaining === 0);
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to delete document.", "danger");
            deleteBtn.disabled = false;
        }
    });
})();
