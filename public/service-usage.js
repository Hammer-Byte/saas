(() => {
    const form = document.getElementById("service-usage-form");
    const pageAlert = document.getElementById("service-usage-alert");

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert(pageAlert);

        const invoiceId = form.elements.namedItem("proforma_id")?.value;
        if (!invoiceId) {
            showAlert(pageAlert, "Select a proforma.", "danger");
            return;
        }

        const submitButton = form.querySelector('button[type="submit"]');
        if (submitButton) submitButton.disabled = true;

        try {
            const response = await fetch(`/api/customer-invoices/${invoiceId}/service-usage`, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    start_date: form.dataset.startDate,
                    end_date: form.dataset.endDate,
                }),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                showAlert(pageAlert, data.error || "Failed to add service usage.", "danger");
                if (submitButton) submitButton.disabled = false;
                return;
            }

            window.location.href = `/app/invoices/${invoiceId}`;
        } catch (error) {
            console.error(error);
            showAlert(pageAlert, "Failed to add service usage.", "danger");
            if (submitButton) submitButton.disabled = false;
        }
    });
})();
