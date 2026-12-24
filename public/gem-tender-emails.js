(() => {
    const page = window.__GEM_TENDER_EMAILS__;
    if (!page) return;

    const DATE_FORMAT = "DD/MM/YYYY HH:mm:ss";
    const accounts = page.smtpAccounts || [];
    const state = { emails: page.emails || [] };

    const tabAlert = document.getElementById("gem-tender-emails-alert");
    const emptyState = document.getElementById("gem-tender-emails-empty");
    const tableWrap = document.getElementById("gem-tender-emails-table-wrap");
    const tbody = document.getElementById("gem-tender-emails-tbody");

    const modalElement = document.getElementById("gem-tender-email-modal");
    const form = document.getElementById("gem-tender-email-form");
    const modalAlert = document.getElementById("gem-tender-email-alert");
    const composePanel = document.getElementById("gem-tender-email-compose");
    const previewPanel = document.getElementById("gem-tender-email-preview");
    const previewFrame = document.getElementById("gem-tender-email-preview-frame");
    const noSmtp = document.getElementById("gem-tender-email-no-smtp");
    const accountWrap = document.getElementById("gem-tender-email-account-select-wrap");
    const accountSelect = document.getElementById("gem-tender-email-account");
    const accountSingle = document.getElementById("gem-tender-email-account-single");
    const toInput = document.getElementById("gem-tender-email-to");
    const toHints = document.getElementById("gem-tender-email-to-hints");
    const ccInput = document.getElementById("gem-tender-email-cc");
    const subjectInput = document.getElementById("gem-tender-email-subject");
    const bodyEditor = document.getElementById("gem-tender-email-body");
    const previewBtn = document.getElementById("gem-tender-email-preview-btn");
    const backBtn = document.getElementById("gem-tender-email-back-btn");
    const sendBtn = document.getElementById("gem-tender-email-send-btn");

    const viewModalElement = document.getElementById("gem-tender-email-view-modal");
    const viewFrame = document.getElementById("gem-tender-email-view-frame");
    const viewLabel = document.getElementById("gem-tender-email-view-label");

    // ---------- history ----------

    function renderEmails() {
        const hasEmails = state.emails.length > 0;
        emptyState.classList.toggle("d-none", hasEmails);
        tableWrap.classList.toggle("d-none", !hasEmails);
        tbody.innerHTML = state.emails
            .map(
                (email) => `
            <tr>
                <td class="text-nowrap">${escapeHtml(getReadableDate(DATE_FORMAT, email.sent_on) || "—")}</td>
                <td>${escapeHtml(email.sent_by_name || "—")}</td>
                <td class="text-break">${escapeHtml(email.to_emails || "")}</td>
                <td class="text-break text-secondary">${escapeHtml(email.cc_emails || "—")}</td>
                <td class="fw-semibold">${escapeHtml(email.subject || "")}</td>
                <td class="text-end">
                    <button type="button" class="btn btn-sm btn-outline-secondary gem-email-view-btn" data-id="${email.id}">View</button>
                </td>
            </tr>`,
            )
            .join("");
    }

    // The body is user-authored HTML: it only ever renders inside a script-less sandboxed iframe.
    function emailDocument({ from, to, cc, subject, bodyHtml }) {
        const header = [
            ["From", from],
            ["To", to],
            ["CC", cc],
            ["Subject", subject],
        ]
            .filter(([, value]) => value)
            .map(([label, value]) => `<div><strong>${label}:</strong> ${escapeHtml(value)}</div>`)
            .join("");
        return `<!doctype html><html><head><meta charset="utf-8"><style>
            body { font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #222; margin: 16px; }
            .hdr { border-bottom: 1px solid #ddd; margin-bottom: 14px; padding-bottom: 8px; font-size: 13px; color: #555; }
        </style></head><body><div class="hdr">${header}</div>${bodyHtml}</body></html>`;
    }

    tbody.addEventListener("click", async (event) => {
        const button = event.target.closest(".gem-email-view-btn");
        if (!button) return;
        hideAlert(tabAlert);
        try {
            const response = await fetch(`/api/gem-tender-emails/${button.dataset.id}`);
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "Could not load the email");
            const email = data.email;
            viewLabel.textContent = email.subject || "Email";
            viewFrame.srcdoc = emailDocument({
                from: email.from_email,
                to: email.to_emails,
                cc: email.cc_emails,
                subject: email.subject,
                bodyHtml: email.body_html,
            });
            bootstrap.Modal.getOrCreateInstance(viewModalElement).show();
        } catch (error) {
            showAlert(tabAlert, error.message);
        }
    });

    // ---------- compose ----------

    function selectedAccount() {
        if (accounts.length === 1) return accounts[0];
        return accounts.find((account) => String(account.id) === accountSelect.value) || accounts[0];
    }

    function setStep(step) {
        const preview = step === "preview";
        composePanel.classList.toggle("d-none", preview);
        previewPanel.classList.toggle("d-none", !preview);
        previewBtn.classList.toggle("d-none", preview);
        backBtn.classList.toggle("d-none", !preview);
        sendBtn.classList.toggle("d-none", !preview);
    }

    function addRecipientHint(label, email) {
        if (!email) return "";
        return `<button type="button" class="btn btn-link btn-sm p-0 me-3 gem-email-hint" data-email="${escapeHtml(email)}">+ ${label}: ${escapeHtml(email)}</button>`;
    }

    modalElement.addEventListener("show.bs.modal", () => {
        hideAlert(modalAlert);
        setStep("compose");
        // Every email found on the tender (buyer, HOD) is a default recipient.
        const foundEmails = [page.buyerEmail, page.hodEmail, ...(page.contactEmails || [])]
            .map((email) => String(email || "").trim())
            .filter(Boolean);
        toInput.value = [...new Map(foundEmails.map((email) => [email.toLowerCase(), email])).values()].join(", ");
        ccInput.value = page.defaultCc || "";
        subjectInput.value = `Regarding GeM tender ${page.tenderNumber}`;
        bodyEditor.innerHTML = "";
        toHints.innerHTML =
            addRecipientHint("Buyer", page.buyerEmail) + addRecipientHint("HOD", page.hodEmail);

        noSmtp.classList.toggle("d-none", accounts.length > 0);
        previewBtn.disabled = accounts.length === 0;
        accountWrap.classList.toggle("d-none", accounts.length < 2);
        accountSingle.classList.toggle("d-none", accounts.length !== 1);
        if (accounts.length === 1) {
            accountSingle.textContent = `Sending from ${accounts[0].label} <${accounts[0].from_email}>`;
        }
        accountSelect.replaceChildren(
            ...accounts.map(
                (account) =>
                    new Option(
                        `${account.label} <${account.from_email}>${account.is_default ? " (default)" : ""}`,
                        String(account.id),
                        false,
                        !!account.is_default,
                    ),
            ),
        );
    });

    toHints.addEventListener("click", (event) => {
        const hint = event.target.closest(".gem-email-hint");
        if (!hint) return;
        const current = toInput.value
            .split(/[\s,;]+/)
            .map((item) => item.trim().toLowerCase())
            .filter(Boolean);
        if (!current.includes(hint.dataset.email.toLowerCase())) {
            toInput.value = [...toInput.value.split(/[\s,;]+/).filter(Boolean), hint.dataset.email].join(", ");
        }
    });

    for (const button of document.querySelectorAll(".gem-email-fmt")) {
        // mousedown keeps the editor's text selection while a toolbar button is clicked.
        button.addEventListener("mousedown", (event) => event.preventDefault());
        button.addEventListener("click", () => {
            const command = button.dataset.cmd;
            if (command === "createLink") {
                const url = window.prompt("Link address (https://…)");
                if (!url || !/^(https?:\/\/|mailto:)/i.test(url.trim())) return;
                document.execCommand(command, false, url.trim());
            } else {
                document.execCommand(command, false, null);
            }
            bodyEditor.focus();
        });
    }

    function compose() {
        return {
            to: toInput.value.trim(),
            cc: ccInput.value.trim(),
            subject: subjectInput.value.trim(),
            bodyHtml: bodyEditor.innerHTML.trim(),
            hasText: !!bodyEditor.textContent.trim(),
        };
    }

    function showPreview() {
        hideAlert(modalAlert);
        const email = compose();
        if (!email.to) return showAlert(modalAlert, "Add at least one recipient in To.");
        if (!email.subject) return showAlert(modalAlert, "Subject is required.");
        if (!email.hasText) return showAlert(modalAlert, "Write the email body first.");
        const account = selectedAccount();
        previewFrame.srcdoc = emailDocument({
            from: account ? `${account.from_name || account.label} <${account.from_email}>` : "",
            to: email.to,
            cc: email.cc,
            subject: email.subject,
            bodyHtml: email.bodyHtml,
        });
        setStep("preview");
    }

    previewBtn.addEventListener("click", showPreview);
    backBtn.addEventListener("click", () => {
        hideAlert(modalAlert);
        setStep("compose");
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        // Enter inside a field must not send: sending only happens from the preview step.
        if (previewPanel.classList.contains("d-none")) return showPreview();

        hideAlert(modalAlert);
        const email = compose();
        const account = selectedAccount();
        sendBtn.disabled = true;
        backBtn.disabled = true;
        try {
            const response = await fetch("/api/gem-tender-emails", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    gem_tender_id: page.tenderId,
                    ...(account ? { smtp_account_id: account.id } : {}),
                    to: email.to,
                    cc: email.cc,
                    subject: email.subject,
                    body_html: email.bodyHtml,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "Could not send the email");
            state.emails = data.emails || state.emails;
            renderEmails();
            bootstrap.Modal.getOrCreateInstance(modalElement).hide();
            showAlert(tabAlert, "Email sent.", "success");
        } catch (error) {
            showAlert(modalAlert, error.message);
        } finally {
            sendBtn.disabled = false;
            backBtn.disabled = false;
        }
    });

    renderEmails();
})();
