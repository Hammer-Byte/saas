(() => {
    const dataElement = document.getElementById("revenue-chart-data");
    if (!dataElement || !window.Chart) return;

    let payload = { payments: [], expenses: [] };
    try {
        payload = JSON.parse(dataElement.textContent || "{}") || payload;
    } catch (error) {
        console.error(error);
        return;
    }

    const payments = Array.isArray(payload.payments) ? payload.payments : [];
    const expenses = Array.isArray(payload.expenses) ? payload.expenses : [];

    const palette = [
        "#0d6efd",
        "#198754",
        "#fd7e14",
        "#6f42c1",
        "#20c997",
        "#dc3545",
        "#0dcaf0",
        "#6610f2",
        "#ffc107",
        "#6c757d",
    ];

    function monthKey(value) {
        const raw = String(value || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
        return raw.slice(0, 7);
    }

    function aggregateByLabel(rows, labelKey) {
        const totals = new Map();
        for (const row of rows) {
            const label = String(row[labelKey] || "Unknown").trim() || "Unknown";
            const amount = Number(row.amount || 0);
            if (!Number.isFinite(amount) || amount === 0) continue;
            totals.set(label, (totals.get(label) || 0) + amount);
        }
        const entries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
        return {
            labels: entries.map(([label]) => label),
            values: entries.map(([, value]) => Math.round(value * 100) / 100),
        };
    }

    function buildMonthlySeries() {
        const months = new Map();
        function ensure(month) {
            if (!months.has(month)) {
                months.set(month, { payments: 0, expenses: 0, loaned: 0 });
            }
            return months.get(month);
        }

        for (const row of payments) {
            const key = monthKey(row.created_on);
            if (!key) continue;
            ensure(key).payments += Number(row.amount || 0) || 0;
        }
        for (const row of expenses) {
            const key = monthKey(row.created_on);
            if (!key) continue;
            const bucket = ensure(key);
            const amount = Number(row.amount || 0) || 0;
            bucket.expenses += amount;
            if (row.loaned) bucket.loaned += amount;
        }

        const labels = [...months.keys()].sort();
        return {
            labels,
            payments: labels.map((key) => Math.round(months.get(key).payments * 100) / 100),
            expenses: labels.map((key) => Math.round(months.get(key).expenses * 100) / 100),
            loaned: labels.map((key) => Math.round(months.get(key).loaned * 100) / 100),
        };
    }

    function doughnutConfig(title, data) {
        return {
            type: "doughnut",
            data: {
                labels: data.labels.length ? data.labels : ["No data"],
                datasets: [
                    {
                        data: data.values.length ? data.values : [1],
                        backgroundColor: data.values.length
                            ? data.labels.map((_, index) => palette[index % palette.length])
                            : ["#e9ecef"],
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: { boxWidth: 12 },
                    },
                    title: { display: false, text: title },
                },
            },
        };
    }

    const byClient = aggregateByLabel(payments, "customer");
    const byProject = aggregateByLabel(payments, "project");
    const monthly = buildMonthlySeries();

    const clientCanvas = document.getElementById("revenue-by-client-chart");
    const projectCanvas = document.getElementById("revenue-by-project-chart");
    const monthlyCanvas = document.getElementById("revenue-monthly-chart");

    if (clientCanvas) new window.Chart(clientCanvas, doughnutConfig("By client", byClient));
    if (projectCanvas) new window.Chart(projectCanvas, doughnutConfig("By project", byProject));
    if (monthlyCanvas) {
        new window.Chart(monthlyCanvas, {
            type: "bar",
            data: {
                labels: monthly.labels.length ? monthly.labels : ["No data"],
                datasets: [
                    {
                        label: "Payments",
                        data: monthly.labels.length ? monthly.payments : [0],
                        backgroundColor: "#198754",
                    },
                    {
                        label: "Expenses",
                        data: monthly.labels.length ? monthly.expenses : [0],
                        backgroundColor: "#dc3545",
                    },
                    {
                        label: "Loaned",
                        data: monthly.labels.length ? monthly.loaned : [0],
                        backgroundColor: "#fd7e14",
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { stacked: false },
                    y: { beginAtZero: true },
                },
                plugins: {
                    legend: { position: "bottom" },
                },
            },
        });
    }
})();
