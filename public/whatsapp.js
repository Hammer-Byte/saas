document.addEventListener("DOMContentLoaded", () => {
    const configured = !!window.__WHATSAPP_CONFIGURED__;
    const form = document.getElementById("whatsapp-test-form");
    const pageAlert = document.getElementById("whatsapp-alert");
    const phoneInput = document.getElementById("whatsapp-phone");
    const templateSelect = document.getElementById("whatsapp-template");
    const previewWrap = document.getElementById("whatsapp-template-preview");
    const previewText = document.getElementById("whatsapp-template-preview-text");
    const headerVariablesWrap = document.getElementById("whatsapp-header-variables");
    const bodyVariablesWrap = document.getElementById("whatsapp-body-variables");
    const sendButton = document.getElementById("whatsapp-send-btn");
    const refreshButton = document.getElementById("whatsapp-refresh-templates-btn");

    let templates = [];

    function showAlert(element, message, type) {
        window.showAlert?.(element, message, type);
    }

    function hideAlert(element) {
        window.hideAlert?.(element);
    }

    function selectedTemplate() {
        const selectedValue = templateSelect.value;
        if (!selectedValue) {
            return null;
        }
        const [name, language] = selectedValue.split("::");
        return templates.find(
            (template) => template.name === name && template.language === language,
        ) || null;
    }

    function renderVariableInputs(container, count, prefix, label) {
        container.innerHTML = "";
        if (!count) {
            container.classList.add("d-none");
            return;
        }
        container.classList.remove("d-none");
        const heading = document.createElement("label");
        heading.className = "form-label";
        heading.textContent = label;
        container.appendChild(heading);

        for (let index = 1; index <= count; index += 1) {
            const field = document.createElement("div");
            field.className = index === count ? "mb-0" : "mb-2";
            const inputId = `${prefix}-${index}`;
            field.innerHTML = `
                <label for="${inputId}" class="form-label small mb-1">{{${index}}}</label>
                <input type="text" class="form-control" id="${inputId}" data-param-index="${index}" maxlength="1024" required />
            `;
            container.appendChild(field);
        }
    }

    function readParameters(container) {
        return [...container.querySelectorAll("input[data-param-index]")].map(
            (input) => input.value.trim(),
        );
    }

    function updateTemplateUi() {
        const template = selectedTemplate();
        if (!template) {
            previewWrap.classList.add("d-none");
            renderVariableInputs(headerVariablesWrap, 0, "whatsapp-header-param", "Header variables");
            renderVariableInputs(bodyVariablesWrap, 0, "whatsapp-body-param", "Body variables");
            return;
        }

        const parts = [];
        if (template.header_text) {
            parts.push(`Header: ${template.header_text}`);
        }
        if (template.body_text) {
            parts.push(template.body_text);
        }
        if (template.footer_text) {
            parts.push(`Footer: ${template.footer_text}`);
        }
        previewText.textContent = parts.join("\n\n") || "(no preview text)";
        previewWrap.classList.remove("d-none");

        renderVariableInputs(
            headerVariablesWrap,
            template.header_param_count || 0,
            "whatsapp-header-param",
            "Header variables",
        );
        renderVariableInputs(
            bodyVariablesWrap,
            template.body_param_count || 0,
            "whatsapp-body-param",
            "Body variables",
        );
    }

    function fillTemplateOptions(nextTemplates) {
        templates = nextTemplates;
        templateSelect.innerHTML = "";

        if (!templates.length) {
            const emptyOption = document.createElement("option");
            emptyOption.value = "";
            emptyOption.textContent = "No approved templates found";
            templateSelect.appendChild(emptyOption);
            updateTemplateUi();
            return;
        }

        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Select a template";
        templateSelect.appendChild(placeholder);

        for (const template of templates) {
            const option = document.createElement("option");
            option.value = `${template.name}::${template.language}`;
            option.textContent = `${template.name} (${template.language})`;
            templateSelect.appendChild(option);
        }
        updateTemplateUi();
    }

    async function loadTemplates() {
        if (!configured) {
            return;
        }
        hideAlert(pageAlert);
        templateSelect.disabled = true;
        refreshButton.disabled = true;
        try {
            const response = await fetch("/api/whatsapp/templates", {
                credentials: "same-origin",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                fillTemplateOptions([]);
                showAlert(pageAlert, data.error || "Could not load templates", "danger");
                return;
            }
            fillTemplateOptions(data.templates || []);
        } catch {
            fillTemplateOptions([]);
            showAlert(pageAlert, "Could not load templates", "danger");
        } finally {
            templateSelect.disabled = false;
            refreshButton.disabled = false;
        }
    }

    templateSelect?.addEventListener("change", updateTemplateUi);
    refreshButton?.addEventListener("click", () => {
        loadTemplates();
    });

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!configured) {
            return;
        }

        const template = selectedTemplate();
        if (!template) {
            showAlert(pageAlert, "Select a template", "danger");
            return;
        }

        const phone = phoneInput.value.trim();
        if (!phone) {
            showAlert(pageAlert, "Phone number is required", "danger");
            return;
        }

        const headerParameters = readParameters(headerVariablesWrap);
        const bodyParameters = readParameters(bodyVariablesWrap);
        if (headerParameters.some((value) => !value) || bodyParameters.some((value) => !value)) {
            showAlert(pageAlert, "Fill all template variables", "danger");
            return;
        }

        sendButton.disabled = true;
        hideAlert(pageAlert);
        try {
            const response = await fetch("/api/whatsapp/messages", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    phone,
                    template_name: template.name,
                    language_code: template.language,
                    header_parameters: headerParameters,
                    body_parameters: bodyParameters,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                showAlert(pageAlert, data.error || "Could not send message", "danger");
                return;
            }
            const suffix = data.message_id ? ` (id: ${data.message_id})` : "";
            showAlert(pageAlert, `${data.message || "Message sent"}${suffix}`, "success");
        } catch {
            showAlert(pageAlert, "Could not send message", "danger");
        } finally {
            sendButton.disabled = false;
        }
    });

    if (configured) {
        loadTemplates();
    } else {
        templateSelect.innerHTML = "";
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "Configure .env first";
        templateSelect.appendChild(option);
    }
});
