document.addEventListener("DOMContentLoaded", () => {
    const pageAlert = document.getElementById("crm-configs-alert");
    const modalElement = document.getElementById("crm-name-modal");
    const form = document.getElementById("crm-name-form");
    const formAlert = document.getElementById("crm-name-form-alert");
    const kindInput = document.getElementById("crm-name-kind");
    const idInput = document.getElementById("crm-name-id");
    const countryIdInput = document.getElementById("crm-name-country-id");
    const nameInput = document.getElementById("crm-name-input");
    const activeInput = document.getElementById("crm-name-active");
    const activeWrap = document.getElementById("crm-name-active-wrap");
    const countryHintWrap = document.getElementById("crm-name-country-hint-wrap");
    const countryHint = document.getElementById("crm-name-country-hint");
    const modalTitle = document.getElementById("crm-name-modal-label");
    const submitButton = document.getElementById("crm-name-submit-btn");
    const modal = modalElement ? bootstrap.Modal.getOrCreateInstance(modalElement) : null;

    function showAlert(element, message, type) {
        window.showAlert?.(element, message, type);
    }

    function hideAlert(element) {
        window.hideAlert?.(element);
    }

    function openModal({
        kind,
        title,
        id = "",
        name = "",
        active = true,
        countryId = "",
        countryName = "",
        showActive = true,
    }) {
        hideAlert(formAlert);
        kindInput.value = kind;
        idInput.value = id ? String(id) : "";
        countryIdInput.value = countryId ? String(countryId) : "";
        nameInput.value = name || "";
        activeInput.checked = !!active;
        activeWrap.hidden = !showActive;
        if (countryName) {
            countryHintWrap.hidden = false;
            countryHint.textContent = `Country: ${countryName}`;
        } else {
            countryHintWrap.hidden = true;
            countryHint.textContent = "";
        }
        modalTitle.textContent = title;
        modal?.show();
        nameInput.focus();
    }

    document.getElementById("open-add-country-btn")?.addEventListener("click", () => {
        openModal({ kind: "country", title: "Add country", showActive: false });
    });

    document.getElementById("open-add-domain-btn")?.addEventListener("click", () => {
        openModal({ kind: "domain", title: "Add domain", showActive: false });
    });

    document.getElementById("open-add-product-btn")?.addEventListener("click", () => {
        openModal({ kind: "product", title: "Add product", showActive: false });
    });

    document.querySelectorAll(".country-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            openModal({
                kind: "country",
                title: "Edit country",
                id: button.dataset.id,
                name: button.dataset.name,
                active: button.dataset.active === "1",
            });
        });
    });

    document.querySelectorAll(".state-add-btn").forEach((button) => {
        button.addEventListener("click", () => {
            openModal({
                kind: "state",
                title: "Add state",
                countryId: button.dataset.countryId,
                countryName: button.dataset.countryName,
                showActive: false,
            });
        });
    });

    document.querySelectorAll(".state-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            openModal({
                kind: "state",
                title: "Edit state",
                id: button.dataset.id,
                name: button.dataset.name,
                active: button.dataset.active === "1",
                countryId: button.dataset.countryId,
            });
        });
    });

    document.querySelectorAll(".domain-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            openModal({
                kind: "domain",
                title: "Edit domain",
                id: button.dataset.id,
                name: button.dataset.name,
                active: button.dataset.active === "1",
            });
        });
    });

    document.querySelectorAll(".product-edit-btn").forEach((button) => {
        button.addEventListener("click", () => {
            openModal({
                kind: "product",
                title: "Edit product",
                id: button.dataset.id,
                name: button.dataset.name,
                active: button.dataset.active === "1",
            });
        });
    });

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(formAlert);

        const kind = kindInput.value;
        const id = idInput.value.trim();
        const name = nameInput.value.trim();
        if (!name) {
            showAlert(formAlert, "Name is required", "danger");
            return;
        }

        const endpoints = {
            country: "/api/crm-configs/countries",
            state: "/api/crm-configs/states",
            domain: "/api/crm-configs/domains",
            product: "/api/crm-configs/products",
        };
        const base = endpoints[kind];
        if (!base) {
            showAlert(formAlert, "Unknown config type", "danger");
            return;
        }

        const payload = { name };
        if (id) {
            payload.active = !!activeInput.checked;
        }
        if (kind === "state" && !id) {
            payload.country_id = Number(countryIdInput.value);
        }

        submitButton.disabled = true;
        try {
            const response = await fetch(id ? `${base}/${id}` : base, {
                method: id ? "PATCH" : "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(formAlert, data.error || "Could not save", "danger");
                return;
            }
            modal?.hide();
            showAlert(pageAlert, data.message || "Saved", "success");
            window.location.reload();
        } catch (error) {
            console.error(error);
            showAlert(formAlert, "Could not save", "danger");
        } finally {
            submitButton.disabled = false;
        }
    });
});
