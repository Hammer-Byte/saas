(() => {
    const page = window.__GEM_SCAN_HISTORY__ || {};
    const labels = page.labels || {};
    const canStopScan = !!page.canStop;
    const canStopAi = !!page.canStopAi;

    const ACTIVE_STATUSES = new Set(["queued", "running", "stopping"]);
    const STATUS_BADGES = {
        completed: "bg-success",
        completed_with_errors: "bg-warning text-dark",
        failed: "bg-danger",
        running: "bg-primary",
        queued: "bg-secondary",
        stopping: "bg-warning text-dark",
        stopped: "bg-dark",
    };
    const OUTCOME_BADGES = {
        inserted: "bg-success",
        partial: "bg-warning text-dark",
        no_results: "bg-light text-dark border",
        no_category_match: "bg-warning text-dark",
        skipped_only: "bg-secondary",
        failed: "bg-danger",
        running: "bg-primary",
        pending: "bg-secondary",
        stopped: "bg-dark",
    };
    const DATE_FORMAT = "DD/MM/YYYY HH:mm:ss";

    const state = {
        runs: page.runs || [],
        expanded: new Set(),
        range: { from: page.range?.from || "", to: page.range?.to || "" },
        details: new Map(), // runId -> { run, items }
        loading: new Set(),
        openDetailKeys: new Set(), // <details> blocks the user opened (survive re-renders)
        categoryTabByRun: new Map(), // runId -> index of the category tab shown
    };

    const tbody = document.getElementById("gem-history-tbody");
    const tableWrap = document.getElementById("gem-history-table-wrap");
    const emptyState = document.getElementById("gem-history-empty");
    const alertElement = document.getElementById("gem-history-alert");
    if (!tbody || !tableWrap || !emptyState) return;

    let lastSignature = "";

    async function apiRequest(url, method = "GET") {
        const response = await fetch(url, { method, credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, status: response.status, data };
    }

    const num = (value) => Number(value || 0);
    const date = (value) => escapeHtml(getReadableDate(DATE_FORMAT, value) || "—");
    const isActive = (run) => ACTIVE_STATUSES.has(run.status);

    function statusBadge(run) {
        const spinner = run.status === "running" || run.status === "stopping"
            ? '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>'
            : "";
        return `<span class="badge ${STATUS_BADGES[run.status] || "bg-secondary"}">${spinner}${escapeHtml(
            labels.status?.[run.status] || run.status || "—",
        )}</span>`;
    }

    const isAiRun = (run) => run?.scan_type === "ai_analysis";
    const starterOf = (run) =>
        run.created_by_name || run.created_by_email || "—";
    // Who actually pressed Scan, or the timer. Empty for runs from before this was recorded.
    const triggerOf = (run) => {
        if (run.trigger_source === "auto") return "Automatic scan (timer)";
        return run.triggered_by_name || run.triggered_by_email || "";
    };
    const typeFilter = document.getElementById("gem-history-type");
    const visibleRuns = () => {
        const wanted = typeFilter?.value || "";
        if (wanted === "ai") return state.runs.filter(isAiRun);
        if (wanted === "scan") return state.runs.filter((run) => !isAiRun(run));
        return state.runs;
    };

    function stopButton(run) {
        if (!(isAiRun(run) ? canStopAi : canStopScan) || !isActive(run)) return "";
        if (run.status === "stopping") {
            return '<button type="button" class="btn btn-sm btn-outline-secondary" disabled>Stopping…</button>';
        }
        return `<button type="button" class="btn btn-sm btn-outline-danger gem-run-stop-btn" data-id="${run.id}">Stop</button>`;
    }

    // ---------- rows ----------

    function formatDuration(totalSeconds) {
        const seconds = Math.max(0, Math.floor(num(totalSeconds)));
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        if (h) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
        if (m) return `${m}m ${String(s).padStart(2, "0")}s`;
        return `${s}s`;
    }

    function runRowHtml(run) {
        return `
        <tr class="gem-run-row" data-id="${run.id}">
            <td>${run.id}</td>
            <td>${escapeHtml(labels.type?.[run.scan_type] || run.scan_type || "—")}</td>
            <td>${statusBadge(run)}</td>
            <td>${escapeHtml(starterOf(run))}${
                triggerOf(run) && triggerOf(run) !== starterOf(run)
                    ? `<div class="text-secondary small">triggered by ${escapeHtml(triggerOf(run))}</div>`
                    : ""
            }</td>
            <td class="text-end fw-semibold">${num(run.tender_count)}${
                isAiRun(run) ? ' <span class="text-secondary small fw-normal">analyzed</span>' : ""
            }</td>
            <td class="text-nowrap">${escapeHtml(formatDuration(run.duration_seconds))}${
                isActive(run) ? ' <span class="text-secondary small">so far</span>' : ""
            }</td>
            <td class="text-end text-nowrap">
                ${stopButton(run)}
                <button type="button" class="btn btn-sm btn-outline-primary gem-run-details-btn" data-id="${run.id}">Details</button>
            </td>
        </tr>`;
    }

    // Category breakdown is shown in the run details modal (aggregated from item details).

    // ---------- inline details ----------

    // A tender code, linked to its page when the tender exists in the database.
    function tenderRef(entry) {
        const code = `<code>${escapeHtml(entry.tender_id)}</code>`;
        return entry.row_id
            ? `<a href="/app/gem-tenders/${encodeURIComponent(entry.row_id)}" target="_blank" rel="noopener">${code}</a>`
            : code;
    }

    // The one tender a search found/added, so the search row can link to it.
    function singleFoundTender(item) {
        const found = [...(item.details?.inserted || []), ...(item.details?.existing || [])].filter(
            (entry) => entry.row_id,
        );
        const unique = [...new Map(found.map((entry) => [entry.row_id, entry])).values()];
        return unique.length === 1 ? unique[0] : null;
    }

    function listBlock(title, titleClass, entries, renderEntry, totalCount, colClass) {
        if (!entries.length) return "";
        const more = num(totalCount) > entries.length ? ` of ${num(totalCount)}` : "";
        return `
        <div class="${colClass}">
            <p class="fw-semibold mb-1 ${titleClass}">${title} (${entries.length}${more})</p>
            <ul class="mb-0 ps-3">${entries.map(renderEntry).join("")}</ul>
        </div>`;
    }

    function itemDetailsHtml(runId, item) {
        const d = item.details || {};
        const key = `${runId}:${item.id}`;
        const blocks = [
            listBlock("Failed", "text-danger", d.failed || [],
                (t) => `<li>${tenderRef(t)} — ${escapeHtml(t.error || "Unknown error")}</li>`,
                item.failed_count, "col-12 col-xl-6"),
            listBlock("Kept in scope", "text-success", d.in_scope || [],
                (t) => `<li>${tenderRef(t)} — matched “${escapeHtml(t.phrase)}”</li>`,
                item.in_scope_count, "col-12 col-xl-6"),
            listBlock("Marked out of scope", "text-warning", d.out_of_scope || [],
                (t) => `<li>${tenderRef(t)} — ${escapeHtml(t.reason || "No in scope phrase matched")}</li>`,
                item.out_of_scope_count, "col-12 col-xl-6"),
            listBlock("Added", "text-success", d.inserted || [],
                (t) => `<li>${tenderRef(t)}</li>`,
                item.inserted_count, "col-12 col-md-6 col-xl-3"),
            listBlock("Already in DB", "", d.existing || [],
                (t) => `<li>${tenderRef(t)}</li>`,
                item.skipped_existing_count, "col-12 col-md-6 col-xl-3 text-secondary"),
            listBlock("RA skipped", "", d.ra || [],
                (t) => `<li><code>${escapeHtml(t.tender_id)}</code>${t.bid ? ` (bid ${escapeHtml(t.bid)})` : ""}</li>`,
                item.skipped_ra_count, "col-12 col-md-6 col-xl-3 text-secondary"),
            listBlock("Skipped (not read or not added)", "text-danger", d.skipped || [],
                (t) => `<li><code>${escapeHtml(t.tender_id)}</code> — ${escapeHtml(t.reason || "Skipped")}</li>`,
                d.skipped_count, "col-12"),
        ].join("");
        const live = item.status === "running" ? liveNowHtml(d) : "";
        if (Array.isArray(d.rows) && d.rows.length) return `${live}${pageTablesHtml(runId, item, d)}`;
        if (!blocks) return live;
        // Runs saved before the per-page table existed keep the old lists.
        return `${live}
        <details data-key="${key}" ${state.openDetailKeys.has(key) ? "open" : ""}>
            <summary class="text-primary small">Tender details</summary>
            <div class="row g-3 mt-1">${blocks}</div>
        </details>`;
    }

    const ROW_RESULTS = {
        inserted: ["Added", "text-bg-success"],
        failed: ["Failed", "text-bg-danger"],
        existing: ["Already in DB", "text-bg-secondary"],
        ra: ["RA skipped", "text-bg-secondary"],
        skipped: ["Skipped", "text-bg-danger"],
    };

    /** What the running search is doing right now. */
    function liveNowHtml(d) {
        const current = d.current;
        if (!current) return "";
        return `<div class="small mb-2"><span class="spinner-border spinner-border-sm text-primary me-2" aria-hidden="true"></span>
            <span class="fw-semibold">${escapeHtml(current.step || "Working")}</span>${
                current.tender_id ? ` <code>${escapeHtml(current.tender_id)}</code>` : ""
            }${
                num(current.page)
                    ? ` <span class="text-secondary">· page ${num(current.page)}${num(current.expected_pages) ? ` of ${num(current.expected_pages)}` : ""}</span>`
                    : ""
            }</div>`;
    }

    /** One collapsible table per GeM results page: every bid on it and what happened to it. */
    function pageTablesHtml(runId, item, d) {
        const running = item.status === "running";
        const pages = new Map();
        for (const row of d.rows) {
            const page = num(row.page);
            if (!pages.has(page)) pages.set(page, []);
            pages.get(page).push(row);
        }
        const lastPage = Math.max(...pages.keys());
        const sections = [...pages.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([page, rows]) => {
                const key = `${runId}:${item.id}:p${page}`;
                const tally = {};
                for (const row of rows) tally[row.kind] = (tally[row.kind] || 0) + 1;
                const summary = Object.entries(tally)
                    .map(([kind, count]) => `${count} ${(ROW_RESULTS[kind]?.[0] || kind).toLowerCase()}`)
                    .join(", ");
                const open = state.openDetailKeys.has(key) || (running && page === lastPage);
                const body = rows
                    .map((row) => {
                        const [label, cls] = ROW_RESULTS[row.kind] || [row.kind, "text-bg-secondary"];
                        const ref = row.row_id
                            ? `<a href="/app/gem-tenders/${encodeURIComponent(row.row_id)}" target="_blank" rel="noopener"><code>${escapeHtml(row.tender_id)}</code></a>`
                            : `<code>${escapeHtml(row.tender_id || "—")}</code>`;
                        const hasKeywords = !!row.category;
                        const scope = row.scope
                            ? row.scope === "in_scope"
                                ? `<span class="badge text-bg-success">In scope</span>${hasKeywords ? "" : ` ${escapeHtml(row.scope_note || "")}`}`
                                : `<span class="badge text-bg-warning">Out of scope</span> ${escapeHtml(row.scope_note || "")}`
                            : "";
                        const match = row.category
                            ? `Category: <strong>${escapeHtml(row.category)}</strong>${
                                  row.percent != null
                                      ? ` · ${escapeHtml(row.percent)}%${row.total ? ` (${num(row.hits)}/${num(row.total)} matched)` : ""}`
                                      : ""
                              }${row.keyword ? ` · searched: <em>${escapeHtml(row.keyword)}</em>` : ""}`
                            : "";
                        const detailParts = [match, scope, escapeHtml(row.note || "")].filter(Boolean);
                        return `<tr>
                            <td class="text-nowrap">${ref}</td>
                            <td><span class="badge ${cls}">${escapeHtml(label)}</span></td>
                            <td class="text-break">${detailParts.join(" · ")}</td>
                        </tr>`;
                    })
                    .join("");
                return `
                <div class="card border-0 shadow-sm mb-2">
                    <details data-key="${key}" ${open ? "open" : ""}>
                        <summary class="card-header bg-white small">
                            <span class="fw-semibold">Page ${page}</span>
                            <span class="text-secondary"> — ${rows.length} bid${rows.length === 1 ? "" : "s"}: ${escapeHtml(summary)}</span>
                        </summary>
                        <div class="table-responsive">
                            <table class="table table-sm table-hover align-middle mb-0 small">
                                <thead class="table-light"><tr><th>Bid</th><th>Result</th><th>Details</th></tr></thead>
                                <tbody>${body}</tbody>
                            </table>
                        </div>
                    </details>
                </div>`;
            })
            .join("");
        return `<div>${sections}</div>`;
    }

    function aggregateCategoryBreakdown(items) {
        const counts = {};
        let vendorsAssigned = 0;
        for (const item of items || []) {
            const d = item.details || {};
            vendorsAssigned += num(d.vendors_assigned);
            for (const [name, count] of Object.entries(d.category_counts || {})) {
                const key = String(name || "").trim() || "Uncategorized";
                counts[key] = (counts[key] || 0) + num(count);
            }
        }
        const rows = Object.entries(counts).sort((a, b) => {
            if (b[1] !== a[1]) return b[1] - a[1];
            return String(a[0]).localeCompare(String(b[0]));
        });
        return { rows, vendorsAssigned };
    }

    function aiCriteriaHtml(settings) {
        if (!settings) return "";
        if (settings.manual) {
            return '<p class="small text-secondary mb-2">Run by hand (tender page or Add tenders).</p>';
        }
        const chips = [
            `Tenders to scan ${num(settings.count ?? settings.batch_size)}${settings.matching != null ? ` (${num(settings.matching)} matched)` : ""}`,
            settings.parallel_count ? `${num(settings.parallel_count)} at once` : "",
            settings.triggered_by ? `Triggered by ${settings.triggered_by}` : "",
            settings.date_from
                ? `Bid ends ${settings.date_from} → ${settings.date_to}`
                : `Bid ends in ${num(settings.ends_from_days)}–${num(settings.ends_within_days)} days`,
            settings.date_from
                ? `Categories: ${(settings.categories || []).length ? settings.categories.join(", ") : "all"}`
                : "",
            "Assigned to starter + decision applied",
        ]
            .filter(Boolean)
            .map((text) => `<span class="badge text-bg-light border me-1 mb-1">${escapeHtml(text)}</span>`)
            .join("");
        return `
        <div class="border rounded bg-white px-3 py-2 mb-3">
            <div class="text-secondary small mb-2">Settings used for this scan</div>
            <div>${chips}</div>
        </div>`;
    }

    const tokenCount = (value) => (value == null ? "?" : Number(value).toLocaleString());

    function aiDetailsHtml(payload) {
        const ai = payload.ai || { items: [] };
        const items = ai.items || [];
        const analyzed = items.filter((item) => item.outcome === "analyzed").length;
        const failed = items.filter((item) => item.outcome === "failed").length;
        const skipped = items.filter((item) => item.outcome === "skipped").length;
        const decisionLabel = (action) =>
            ({ ineligible: "Not eligible" })[action] ||
            String(action).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
        const decisionCounts = new Map();
        let noDecision = 0;
        let appliedCount = 0;
        for (const item of items) {
            if (item.outcome !== "analyzed") continue;
            if (!item.decision) {
                noDecision += 1;
                continue;
            }
            decisionCounts.set(item.decision, (decisionCounts.get(item.decision) || 0) + 1);
            if (num(item.decision_applied)) appliedCount += 1;
        }
        const chip = (label, count, cls = "text-bg-light border") =>
            `<span class="badge ${cls} me-1 mb-1 fs-6 fw-normal">${escapeHtml(label)} <strong>${count}</strong></span>`;
        const decisionChips = [
            ...[...decisionCounts.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([action, count]) => chip(decisionLabel(action), count)),
            ...(noDecision ? [chip("No decision", noDecision)] : []),
            // Tenders the AI could not answer for (or that were skipped) are part of the picture too.
            ...(failed ? [chip("Failed", failed, "text-bg-danger")] : []),
            ...(skipped ? [chip("Skipped", skipped, "text-bg-secondary")] : []),
        ].join("");
        const decisionsBlock = items.length
            ? `
            <div class="border rounded bg-white px-3 py-2 mb-3">
                <div class="text-secondary small mb-2">AI decisions${
                    appliedCount ? ` — applied to ${appliedCount} tender(s)` : ""
                }</div>
                <div>${decisionChips || '<span class="text-secondary small">No tender was analysed.</span>'}</div>
            </div>`
            : "";
        const stats = [
            ["Picked", num(payload.run?.keyword_count) || items.length, ""],
            ["Analyzed", analyzed, analyzed ? "text-success" : ""],
            ...(skipped ? [["Skipped", skipped, "text-secondary"]] : []),
            ["Failed", failed, failed ? "text-danger" : ""],
        ]
            .map(
                ([label, value, cls]) => `
            <div class="col-4 col-md-3">
                <div class="border rounded bg-white px-3 py-2 h-100">
                    <div class="text-secondary small">${label}</div>
                    <div class="h5 mb-0 ${cls}">${value}</div>
                </div>
            </div>`,
            )
            .join("");
        const rows = items
            .map((item) => {
                const tender = item.gem_tender_row_id
                    ? `<a href="/app/gem-tenders/${encodeURIComponent(item.gem_tender_row_id)}" target="_blank" rel="noopener"><code>${escapeHtml(item.tender_id)}</code></a>`
                    : `<code>${escapeHtml(item.tender_id)}</code>`;
                // AI analysis: did we reach the platform and get a usable response back?
                const analysis =
                    item.outcome === "analyzed"
                        ? '<span class="badge text-bg-success">Success</span>'
                        : item.outcome === "failed"
                        ? '<span class="badge text-bg-danger">Failed</span>'
                        : '<span class="badge text-bg-secondary">Skipped</span>';
                // Action: the decision parsed from the response.
                const action = item.decision
                    ? `<span class="fw-semibold">${escapeHtml(decisionLabel(item.decision))}</span>${
                          num(item.decision_applied)
                              ? ' <span class="badge text-bg-success">applied</span>'
                              : ' <span class="badge text-bg-secondary">not applied</span>'
                      }`
                    : '<span class="text-secondary">—</span>';
                // Explanation: the response's status + description (the stored text ends with an "Action: …" note).
                let explanation;
                if (item.outcome === "analyzed") {
                    const lines = String(item.description || "").split("\n");
                    const note = lines.length > 1 && /^Action:/.test(lines[lines.length - 1]) ? lines.pop() : "";
                    explanation = `
                        <div class="fw-semibold text-capitalize">${escapeHtml(String(item.status || "—").replace(/_/g, " "))}</div>
                        <div>${escapeHtml(lines.join("\n") || "—")}</div>
                        ${note ? `<div class="text-secondary mt-1">${escapeHtml(note)}</div>` : ""}
                        ${
                            item.input_tokens != null || item.output_tokens != null
                                ? `<div class="text-secondary">Tokens: ${tokenCount(item.input_tokens)} in / ${tokenCount(item.output_tokens)} out</div>`
                                : ""
                        }`;
                } else {
                    explanation = `<span class="${item.outcome === "failed" ? "text-danger" : "text-secondary"}">${escapeHtml(
                        item.error_message || (item.outcome === "failed" ? "Unknown error" : "Skipped"),
                    )}</span>`;
                }
                return `
                <tr>
                    <td>${num(item.position)}</td>
                    <td class="text-nowrap">${tender}</td>
                    <td>${analysis}</td>
                    <td class="text-nowrap">${action}</td>
                    <td>${explanation}</td>
                </tr>`;
            })
            .join("");
        const table = items.length
            ? `
            <div class="table-responsive bg-white border rounded">
                <table class="table table-sm align-top mb-0 small">
                    <thead class="table-light">
                        <tr><th>#</th><th>Tender</th><th>AI analysis</th><th>Action</th><th class="w-50">Explanation</th></tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`
            : '<p class="text-secondary small mb-0">No tenders recorded for this batch.</p>';
        return `
        <div class="p-3">
            <div class="row g-2 mb-3">${stats}</div>
            ${decisionsBlock}
            ${aiCriteriaHtml(ai.settings)}
            ${table}
        </div>`;
    }

    // ---------- scan result: one tab per category ----------

    const ROW_STATUS = {
        inserted: ["New", "text-bg-success"],
        existing: ["Skipped — already in system", "text-bg-secondary"],
        ra: ["Skipped — reverse auction", "text-bg-secondary"],
        skipped: ["Skipped", "text-bg-secondary"],
        failed: ["Failed", "text-bg-danger"],
    };

    function categoryTabNames(items) {
        const names = [];
        const add = (name) => {
            const value = String(name || "").trim();
            if (value && !names.includes(value)) names.push(value);
        };
        for (const item of items) {
            for (const name of item.details?.categories || []) add(name);
            for (const row of item.details?.rows || []) for (const name of row.categories || []) add(name);
        }
        return names;
    }

    function aiCellHtml(row, aiByRowId, aiRun, runActive) {
        if (row.kind !== "inserted") return '<span class="text-secondary">—</span>';
        const ai = row.row_id ? aiByRowId.get(String(row.row_id)) : null;
        if (!ai) {
            if (!aiRun) return '<span class="text-secondary">—</span>';
            return runActive || isActive(aiRun.run)
                ? '<span class="text-secondary"><span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Waiting for AI</span>'
                : '<span class="text-secondary">Not analysed</span>';
        }
        if (ai.outcome === "failed") {
            return `<span class="badge text-bg-danger">AI failed</span> <span class="small text-secondary">${escapeHtml(ai.error_message || "")}</span>`;
        }
        if (ai.outcome !== "analyzed") {
            return `<span class="badge text-bg-secondary">AI skipped</span> <span class="small text-secondary">${escapeHtml(ai.error_message || ai.description || "")}</span>`;
        }
        const action = ai.decision
            ? `<span class="badge text-bg-primary">${escapeHtml(String(ai.decision).replace(/_/g, " "))}</span>${
                  num(ai.decision_applied) ? "" : ' <span class="badge text-bg-secondary">not applied</span>'
              }`
            : "";
        const lines = String(ai.description || "").split("\n");
        if (lines.length > 1 && /^Action:/.test(lines[lines.length - 1])) lines.pop();
        return `<div><span class="fw-semibold text-capitalize">${escapeHtml(String(ai.status || "analysed").replace(/_/g, " "))}</span> ${action}</div>
            <div class="small text-secondary">${escapeHtml(lines.join(" ").slice(0, 400))}</div>`;
    }

    function categoryTabsHtml(run, items, aiRun) {
        const names = categoryTabNames(items);
        if (!names.length) return "";
        const runActive = isActive(run);
        const aiByRowId = new Map(
            (aiRun?.ai?.items || []).filter((item) => item.gem_tender_row_id).map((item) => [String(item.gem_tender_row_id), item]),
        );
        let selected = state.categoryTabByRun.get(run.id) ?? 0;
        if (selected >= names.length) selected = 0;

        const tabs = names
            .map((name, index) => {
                const count = items.reduce(
                    (total, item) =>
                        total +
                        (item.details?.rows || []).filter(
                            (row) => row.kind === "inserted" && (row.categories || []).includes(name),
                        ).length,
                    0,
                );
                return `<li class="nav-item"><button type="button" class="nav-link${index === selected ? " active" : ""}" data-cat-tab="${index}">
                    ${escapeHtml(name)}${count ? ` <span class="badge text-bg-success ms-1">${count}</span>` : ""}</button></li>`;
            })
            .join("");

        const name = names[selected];
        const sections = [];
        for (const item of items) {
            const searched = (item.details?.categories || []).includes(name);
            const rows = (item.details?.rows || []).filter((row) => (row.categories || []).includes(name));
            if (!searched && !rows.length) continue;
            const pages = new Map();
            for (const row of rows) {
                const page = num(row.page);
                if (!pages.has(page)) pages.set(page, []);
                pages.get(page).push(row);
            }
            if (!pages.size) {
                sections.push(`<div class="small text-secondary mb-2">Searched “${escapeHtml(item.label)}” — ${
                    item.status === "running" || item.status === "pending" ? "in progress" : "no tenders found"
                }.</div>`);
                continue;
            }
            const lastPage = Math.max(...pages.keys());
            for (const [page, pageRows] of [...pages.entries()].sort((a, b) => a[0] - b[0])) {
                const key = `${run.id}:${item.id}:c${selected}:p${page}`;
                const tally = {};
                for (const row of pageRows) tally[row.kind] = (tally[row.kind] || 0) + 1;
                const summary = Object.entries(tally)
                    .map(([kind, count]) => `${count} ${kind === "inserted" ? "new" : "skipped"}`)
                    .join(", ");
                const open = state.openDetailKeys.has(key) || (runActive && item.status === "running" && page === lastPage);
                const body = pageRows
                    .map((row) => {
                        const [label, cls] = ROW_STATUS[row.kind] || [row.kind, "text-bg-secondary"];
                        const ref = row.row_id
                            ? `<a href="/app/gem-tenders/${encodeURIComponent(row.row_id)}" target="_blank" rel="noopener"><code>${escapeHtml(row.tender_id)}</code></a>`
                            : `<code>${escapeHtml(row.tender_id || "—")}</code>`;
                        return `<tr>
                            <td class="text-nowrap">${ref}</td>
                            <td><span class="badge ${cls}">${escapeHtml(label)}</span>${
                                row.note ? `<div class="small text-secondary">${escapeHtml(row.note)}</div>` : ""
                            }</td>
                            <td>${aiCellHtml(row, aiByRowId, aiRun, runActive)}</td>
                        </tr>`;
                    })
                    .join("");
                sections.push(`
                <div class="card border-0 shadow-sm mb-2">
                    <details data-key="${key}" ${open ? "open" : ""}>
                        <summary class="card-header bg-white small">
                            <span class="fw-semibold">“${escapeHtml(item.label)}” · Page ${page}</span>
                            <span class="text-secondary"> — ${pageRows.length} bid${pageRows.length === 1 ? "" : "s"}: ${escapeHtml(summary)}</span>
                        </summary>
                        <div class="table-responsive">
                            <table class="table table-sm table-hover align-middle mb-0 small">
                                <thead class="table-light"><tr><th>Tender</th><th>Status</th><th class="w-50">AI analysis</th></tr></thead>
                                <tbody>${body}</tbody>
                            </table>
                        </div>
                    </details>
                </div>`);
            }
        }
        return `
        <ul class="nav nav-tabs flex-nowrap overflow-auto mb-3">${tabs}</ul>
        ${sections.join("") || '<p class="text-secondary small">Nothing found for this category yet.</p>'}`;
    }

    function detailsHtml(runId) {
        const payload = state.details.get(runId);
        if (!payload) {
            return `<div class="p-3 text-secondary small">${
                state.loading.has(runId) ? "Loading details…" : "No details available."
            }</div>`;
        }
        if (isAiRun(payload.run)) return aiDetailsHtml(payload);
        const items = payload.items || [];
        const run = payload.run || {};
        const sum = (key) => items.reduce((total, item) => total + num(item[key]), 0);
        const failed = sum("failed_count");
        const { vendorsAssigned } = aggregateCategoryBreakdown(items);
        // Every bid that was dealt with, whatever the outcome (added, already there, RA, failed, skipped).
        const processed =
            sum("inserted_count") +
            sum("skipped_existing_count") +
            sum("skipped_ra_count") +
            failed +
            items.reduce((total, item) => total + num(item.details?.skipped_count), 0);
        const processedText = `${processed}${sum("total_records") ? ` of ${sum("total_records")}` : ""}`;
        const stats = [
            ...(items.length > 1 ? [["Searches", items.length, ""]] : []),
            ["GeM records found", sum("total_records"), ""],
            ["Processed so far", processedText, sum("total_records") && processed >= sum("total_records") ? "text-success" : ""],
            ["New tenders", sum("inserted_count"), "text-success"],
            ["In scope", sum("in_scope_count"), sum("in_scope_count") ? "text-success" : ""],
            ["Marked out of scope", sum("out_of_scope_count"), sum("out_of_scope_count") ? "text-warning" : ""],
            ["Vendors assigned", vendorsAssigned, vendorsAssigned ? "text-success" : ""],
            ["Already in DB", sum("skipped_existing_count"), ""],
            ["RA skipped", sum("skipped_ra_count"), ""],
            ["Failed tenders", failed, failed ? "text-danger" : ""],
        ]
            .map(
                ([label, value, cls]) => `
            <div class="col-6 col-md-4 col-xl">
                <div class="border rounded bg-white px-3 py-2 h-100">
                    <div class="text-secondary small">${label}</div>
                    <div class="h5 mb-0 ${cls}">${value}</div>
                </div>
            </div>`,
            )
            .join("");

        let table = '<p class="text-secondary small mb-0">No per-search details recorded for this run.</p>';
        if (items.length) {
            const rows = items
                .map((item, index) => {
                    // A search still "running" inside a finished run was interrupted; never show it as live.
                    const outcome =
                        item.outcome || (!isActive(run) && item.status === "running" ? "failed" : item.status);
                    const pages = `${num(item.pages_scanned)}${num(item.expected_pages) ? `/${num(item.expected_pages)}` : ""}${
                        num(item.ended_early)
                            ? ' <span class="text-secondary" title="Results shrank while scanning (bids closed); reached the real last page early">*</span>'
                            : ""
                    }`;
                    return `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHtml(labels.itemType?.[item.item_type] || item.item_type)}</td>
                    <td class="fw-semibold">${escapeHtml(item.label)}${(() => {
                        const found = singleFoundTender(item);
                        return found
                            ? ` <a class="small fw-normal" href="/app/gem-tenders/${encodeURIComponent(found.row_id)}" target="_blank" rel="noopener">Open tender ↗</a>`
                            : "";
                    })()}</td>
                    <td class="text-secondary">${escapeHtml(item.matched_category_text || "—")}</td>
                    <td><span class="badge ${OUTCOME_BADGES[outcome] || "bg-secondary"}">${escapeHtml(
                        labels.outcome?.[outcome] || outcome || "—",
                    )}</span></td>
                    <td class="text-end">${num(item.total_records)}</td>
                    <td class="text-end">${pages}</td>
                    <td class="text-end ${num(item.inserted_count) ? "text-success fw-semibold" : ""}">${num(item.inserted_count)}</td>
                    <td class="text-end ${num(item.in_scope_count) ? "text-success fw-semibold" : ""}">${num(item.in_scope_count)}</td>
                    <td class="text-end ${num(item.out_of_scope_count) ? "text-warning fw-semibold" : ""}">${num(item.out_of_scope_count)}</td>
                    <td class="text-end">${num(item.skipped_existing_count)}</td>
                    <td class="text-end">${num(item.skipped_ra_count)}</td>
                    <td class="text-end ${num(item.failed_count) ? "text-danger fw-semibold" : ""}">${num(item.failed_count)}</td>
                    <td class="text-danger">${escapeHtml(item.error_message || "")}</td>
                </tr>`;
                })
                .join("");
            table = `
            <div class="table-responsive bg-white border rounded">
                <table class="table table-sm align-middle mb-0 small">
                    <thead class="table-light">
                        <tr>
                            <th>#</th><th>Type</th><th>Searched</th><th>Categories</th><th>Result</th>
                            <th class="text-end">Records</th><th class="text-end">Pages</th>
                            <th class="text-end">New</th><th class="text-end">In scope</th><th class="text-end">Out of scope</th>
                            <th class="text-end">In DB</th><th class="text-end">RA</th><th class="text-end">Failed</th>
                            <th>Error</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`;
        }

        // One search: the summary cards above already hold its numbers, so the table would only repeat them.
        if (items.length === 1) {
            const only = items[0];
            table = only.error_message
                ? `<div class="alert alert-danger small mb-0">${escapeHtml(only.error_message)}</div>`
                : "";
        }

        // A category scan: one tab per category, pages under it, AI result per new tender.
        const tabsView = items.some((item) => (item.details?.categories || []).length)
            ? categoryTabsHtml(run, items, payload.aiRun)
            : "";
        if (tabsView) {
            return `
            <div class="p-3">
                <div class="row g-2 mb-3">${stats}</div>
                ${tabsView}
                <details class="mt-3" data-key="${run.id}:searches">
                    <summary class="small text-primary">Searches (${items.length})</summary>
                    <div class="mt-2">${table}</div>
                </details>
            </div>`;
        }

        // "Add tenders" with the AI box ticked: the AI results follow the search results, same table as AI runs.
        const aiSection = payload.aiRun
            ? `
            <div class="mt-4">
                <h3 class="h6 mb-0 px-3">AI analysis ${statusBadge(payload.aiRun.run)}</h3>
                ${aiDetailsHtml({ run: payload.aiRun.run, ai: payload.aiRun.ai })}
            </div>`
            : "";

        // Per-search results sit directly under the summary table: one card per results page.
        const resultCards = items
            .map((item) => {
                const inner = itemDetailsHtml(run.id, item);
                if (!inner) return "";
                return `<div class="mt-3">${
                    items.length > 1 ? `<h3 class="h6 mb-2">${escapeHtml(item.label)}</h3>` : ""
                }${inner}</div>`;
            })
            .join("");
        return `
        <div class="p-3">
            <div class="row g-2 mb-3">${stats}</div>
            ${table}
            ${resultCards}
        </div>${aiSection}`;
    }

    function runMetaHtml(run) {
        const starter = starterOf(run);
        const aiModel = state.details.get(run.id)?.ai?.model || "—";
        const rows = [
            ["Type", labels.type?.[run.scan_type] || run.scan_type || "—"],
            isAiRun(run)
                ? ["Model", aiModel]
                : [
                      "Date range",
                      run.date_start || run.date_end
                          ? `${run.date_start || "—"} → ${run.date_end || "—"}`
                          : "—",
                  ],
            ["Started by", starter],
            ...(triggerOf(run) ? [["Triggered by", triggerOf(run)]] : []),
            ["Started", getReadableDate(DATE_FORMAT, run.started_on) || "—"],
            ["Finished", isActive(run) ? "Still running" : getReadableDate(DATE_FORMAT, run.finished_on) || "—"],
            ["Duration", formatDuration(run.duration_seconds)],
            ...(isAiRun(run) || num(run.keyword_count) > 1
                ? [[isAiRun(run) ? "Tenders picked" : "Searches", num(run.keyword_count)]]
                : []),
        ]
            .map(
                ([label, value]) => `
            <div class="col-6 col-md-4">
                <div class="text-secondary small">${label}</div>
                <div class="fw-semibold">${escapeHtml(String(value))}</div>
            </div>`,
            )
            .join("");
        const summary = run.error_message
            ? `<div class="alert ${run.status === "failed" ? "alert-danger" : "alert-light border"} py-2 small mt-3 mb-0">${escapeHtml(run.error_message)}</div>`
            : "";
        return `<div class="row g-2">${rows}</div>${summary}`;
    }

    // ---------- popup ----------

    const modalElement = document.getElementById("gem-run-modal");
    const modalTitle = document.getElementById("gem-run-modal-title");
    const modalBody = document.getElementById("gem-run-modal-body");
    const modalFooter = document.getElementById("gem-run-modal-footer");
    let modalSignature = "";

    const openRunId = () => [...state.expanded][0] || null;

    function renderModal() {
        const runId = openRunId();
        if (!runId) return;
        const run = state.runs.find((item) => item.id === runId) || state.details.get(runId)?.run;
        if (!run) return;
        const title = `Scan #${run.id}`;
        const body = `<div class="mb-3">${runMetaHtml(run)}</div>${detailsHtml(runId)}`;
        const footer = stopButton(run);
        const signature = title + statusBadge(run) + body + footer;
        if (signature === modalSignature) return;
        modalSignature = signature;
        modalTitle.innerHTML = `${escapeHtml(title)} ${statusBadge(run)}`;
        modalBody.innerHTML = body;
        modalFooter.querySelector("[data-stop-slot]").innerHTML = footer;
    }

    // ---------- render / data ----------

    typeFilter?.addEventListener("change", () => render());

    function render() {
        const runs = visibleRuns();
        const hasRuns = runs.length > 0;
        emptyState.classList.toggle("d-none", hasRuns);
        tableWrap.classList.toggle("d-none", !hasRuns);
        const countLabel = document.getElementById("gem-history-count");
        if (countLabel) {
            countLabel.textContent = `${runs.length} run${runs.length === 1 ? "" : "s"}`;
        }

        const html = runs.map(runRowHtml).join("");
        if (html !== lastSignature) {
            // Only touch the DOM when something changed: keeps scroll, selection and focus.
            lastSignature = html;
            tbody.innerHTML = html;
        }
        renderModal();
    }

    async function loadDetails(runId) {
        state.loading.add(runId);
        render();
        try {
            const { ok, data } = await apiRequest(`/api/gem-tender-scan-runs/${runId}`);
            if (ok) state.details.set(runId, {
                    run: data.run,
                    items: data.items || [],
                    ai: data.ai || null,
                    aiRun: data.ai_run || null,
                });
        } catch (error) {
            console.error(error);
        } finally {
            state.loading.delete(runId);
            render();
        }
    }

    function openRun(runId) {
        state.expanded.clear();
        state.expanded.add(runId);
        modalSignature = "";
        modalBody.innerHTML = "";
        bootstrap.Modal.getOrCreateInstance(modalElement).show();
        render();
        loadDetails(runId);
    }

    modalElement.addEventListener("hidden.bs.modal", () => {
        state.expanded.clear();
        modalSignature = "";
    });

    function listUrl() {
        const params = new URLSearchParams({ from: state.range.from, to: state.range.to });
        // Expanded runs stay listed even if they started outside the range.
        if (state.expanded.size) params.set("include", [...state.expanded].join(","));
        return `/api/gem-tender-scan-runs?${params}`;
    }

    let refreshSeq = 0;
    async function refresh() {
        const seq = ++refreshSeq;
        try {
            const { ok, data } = await apiRequest(listUrl());
            // Ignore answers for a range the user has already moved away from.
            if (ok && seq === refreshSeq) {
                state.runs = data.runs || [];
                render();
            }
        } catch (error) {
            console.error(error);
        }
        // The open run's details are reloaded too. There is no automatic polling: the Refresh button does this.
        const refreshing = [];
        for (const runId of state.expanded) {
            const run = state.runs.find((item) => item.id === runId);
            if (!run) continue;
            refreshing.push(loadDetailsQuiet(runId));
        }
        await Promise.all(refreshing);
    }

    async function loadDetailsQuiet(runId) {
        try {
            const { ok, data } = await apiRequest(`/api/gem-tender-scan-runs/${runId}`);
            if (ok) {
                state.details.set(runId, {
                    run: data.run,
                    items: data.items || [],
                    ai: data.ai || null,
                    aiRun: data.ai_run || null,
                });
                render();
            }
        } catch (error) {
            console.error(error);
        }
    }

    // ---------- events ----------

    async function stopRun(runId) {
        const confirmed = await showConfirm({
            title: `Stop scan #${runId}?`,
            description:
                "The scan ends after the tender it is working on. Tenders already added are kept, and a new scan will skip them.",
            choices: [
                { label: "Keep running", value: false, variant: "outline-secondary" },
                { label: "Stop scan", value: true, variant: "danger" },
            ],
        });
        if (!confirmed) return;
        try {
            const { ok, data } = await apiRequest(`/api/gem-tender-scan-runs/${runId}/stop`, "POST");
            if (!ok) {
                showAlert(alertElement, data.error || "Failed to stop the scan.");
            } else {
                showAlert(alertElement, data.message || "Stopping the scan.", "success");
            }
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to stop the scan.");
        }
        await refresh();
    }

    tbody.addEventListener("click", (event) => {
        const stopBtn = event.target.closest(".gem-run-stop-btn");
        if (stopBtn) {
            stopRun(Number(stopBtn.dataset.id));
            return;
        }
        const detailsBtn = event.target.closest(".gem-run-details-btn");
        if (detailsBtn) openRun(Number(detailsBtn.dataset.id));
    });

    // Manual refresh (no polling): list button and the dialog's own button.
    async function manualRefresh(button) {
        if (button) {
            button.disabled = true;
            button.dataset.label = button.textContent;
            button.textContent = "Refreshing…";
        }
        try {
            await refresh();
            modalSignature = "";
            render();
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = button.dataset.label || "Refresh";
            }
        }
    }
    document.getElementById("gem-history-refresh")?.addEventListener("click", (event) =>
        manualRefresh(event.currentTarget),
    );
    document.getElementById("gem-run-refresh")?.addEventListener("click", (event) =>
        manualRefresh(event.currentTarget),
    );

    modalFooter.addEventListener("click", (event) => {
        const stopBtn = event.target.closest(".gem-run-stop-btn");
        if (stopBtn) stopRun(Number(stopBtn.dataset.id));
    });

    modalBody.addEventListener("click", (event) => {
        const tab = event.target.closest("[data-cat-tab]");
        const runId = openRunId();
        if (!tab || !runId) return;
        state.categoryTabByRun.set(runId, Number(tab.dataset.catTab));
        render();
    });

    // <details> does not bubble "toggle"; capture it to remember what the user opened.
    modalBody.addEventListener(
        "toggle",
        (event) => {
            const key = event.target?.dataset?.key;
            if (!key) return;
            if (event.target.open) state.openDetailKeys.add(key);
            else state.openDetailKeys.delete(key);
        },
        true,
    );

    // ---------- date range ----------

    const filterForm = document.getElementById("gem-history-filter");
    const fromInput = document.getElementById("gem-history-from");
    const toInput = document.getElementById("gem-history-to");

    const toKey = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const daysAgo = (n) => {
        const d = new Date();
        d.setDate(d.getDate() - n);
        return toKey(d);
    };

    async function applyRange(from, to) {
        if (!from || !to) return;
        if (from > to) [from, to] = [to, from];
        state.range = { from, to };
        fromInput.value = from;
        toInput.value = to;
        // Different range = different list; close any open popup.
        bootstrap.Modal.getInstance(modalElement)?.hide();
        state.expanded.clear();
        state.details.clear();
        const params = new URLSearchParams({ from, to });
        // Keep the Scanner History tab selected when this panel is embedded there.
        if (new URLSearchParams(window.location.search).get("tab") === "history") {
            params.set("tab", "history");
        }
        history.replaceState(null, "", `?${params}`);
        lastSignature = "";
        await refresh();
    }

    filterForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        applyRange(fromInput.value, toInput.value);
    });

    filterForm?.addEventListener("click", (event) => {
        const preset = event.target.closest("[data-range]")?.dataset.range;
        if (!preset) return;
        if (preset === "today") applyRange(daysAgo(0), daysAgo(0));
        else if (preset === "yesterday") applyRange(daysAgo(1), daysAgo(1));
        else applyRange(daysAgo(Number(preset) - 1), daysAgo(0));
    });

    // ---------- start ----------

    render();
    // Deep link (?open=ID, e.g. from the summary email) opens that run's popup.
    if (page.openRunId && state.runs.some((run) => run.id === page.openRunId)) {
        openRun(page.openRunId);
    }
})();
