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
        selected: new Set(), // scans ticked for "Stop selected"
    };

    const tbody = document.getElementById("gem-history-tbody");
    const tableWrap = document.getElementById("gem-history-table-wrap");
    const emptyState = document.getElementById("gem-history-empty");
    const alertElement = document.getElementById("gem-history-alert");
    if (!tbody || !tableWrap || !emptyState) return;

    let lastSignature = "";

    async function apiRequest(url, method = "GET", body = null) {
        const response = await fetch(url, {
            method,
            credentials: "same-origin",
            ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, status: response.status, data };
    }

    const num = (value) => Number(value || 0);
    const date = (value) => escapeHtml(getReadableDate(DATE_FORMAT, value) || "—");
    const isActive = (run) => ACTIVE_STATUSES.has(run.status);
    // Queued and not started yet: the time only starts counting when the scan really begins.
    const waiting = (run) => run.status === "queued" || !run.started_on;
    // A running scan whose agent went quiet; the next agent carries on with it.
    const agentGone = (run) => run.status === "running" && String(run.error_message || "").startsWith("Waiting for an agent");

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
    const visibleRuns = () => state.runs;

    const RETRYABLE = new Set(["failed", "stopped", "completed_with_errors"]);
    function retryButton(run) {
        if (!canStopScan || isAiRun(run) || run.scan_type !== "date_range" || !RETRYABLE.has(run.status)) return "";
        return `<button type="button" class="btn btn-sm btn-outline-primary gem-run-retry-btn" data-id="${run.id}">Retry</button>`;
    }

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

    // A scan can be ticked when the user may stop it and it is queued or running (not already stopping).
    const stoppable = (run) =>
        (isAiRun(run) ? canStopAi : canStopScan) && isActive(run) && run.status !== "stopping";
    const showSelection = canStopScan || canStopAi;

    function runRowHtml(run) {
        return `
        <tr class="gem-run-row" data-id="${run.id}">${
            showSelection
                ? `<td>${
                      stoppable(run)
                          ? `<input type="checkbox" class="form-check-input gem-run-select" data-id="${run.id}" aria-label="Select scan ${run.id}"${state.selected.has(run.id) ? " checked" : ""}>`
                          : ""
                  }</td>`
                : ""
        }
            <td>${run.id}</td>
            <td>${escapeHtml(labels.type?.[run.scan_type] || run.scan_type || "—")}${
                run.keyword && !isAiRun(run) ? `<div class="small text-secondary">${escapeHtml(run.keyword)}</div>` : ""
            }</td>
            <td class="text-nowrap small">${
                run.scan_type === "date_range" && (run.date_start || run.date_end)
                    ? `${escapeHtml(String(run.date_start || "—").slice(0, 10))} → ${escapeHtml(String(run.date_end || "—").slice(0, 10))}`
                    : '<span class="text-secondary">—</span>'
            }</td>
            <td>${statusBadge(run)}</td>
            <td>${escapeHtml(starterOf(run))}${
                triggerOf(run) && triggerOf(run) !== starterOf(run)
                    ? `<div class="text-secondary small">triggered by ${escapeHtml(triggerOf(run))}</div>`
                    : ""
            }</td>
            <td class="text-end fw-semibold">${num(run.tender_count)}${
                isAiRun(run) ? ' <span class="text-secondary small fw-normal">analyzed</span>' : ""
            }${
                num(run.agent_total)
                    ? `<div class="text-secondary small fw-normal">${num(run.agent_processed)} of ${num(run.agent_total)} processed</div>`
                    : ""
            }</td>
            <td class="text-nowrap">${
                waiting(run)
                    ? '<span class="text-secondary">Waiting for an agent</span>'
                    : `${escapeHtml(formatDuration(run.duration_seconds))}${
                          isActive(run) ? ' <span class="text-secondary small">so far</span>' : ""
                      }${agentGone(run) ? '<div class="text-warning-emphasis small">Waiting for an agent</div>' : ""}`
            }</td>
            <td class="text-end text-nowrap">
                ${stopButton(run)}${retryButton(run)}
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
                        const match = row.category
                            ? `Category: <strong>${escapeHtml(row.category)}</strong>${
                                  row.percent != null
                                      ? ` · ${escapeHtml(row.percent)}%${row.total ? ` (${num(row.hits)}/${num(row.total)} matched)` : ""}`
                                      : ""
                              }${row.keyword ? ` · searched: <em>${escapeHtml(row.keyword)}</em>` : ""}`
                            : "";
                        const detailParts = [match, escapeHtml(row.note || "")].filter(Boolean);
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

    // ---------- scan result: the tenders of a keyword scan ----------

    const ROW_STATUS = {
        inserted: ["New", "text-bg-success"],
        existing: ["Skipped — already in system", "text-bg-secondary"],
        ra: ["Skipped — reverse auction", "text-bg-secondary"],
        skipped: ["Skipped", "text-bg-secondary"],
        failed: ["Failed", "text-bg-danger"],
    };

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
                  num(ai.decision_applied)
                      ? ' <span class="badge text-bg-success">applied</span>'
                      : ' <span class="badge text-bg-warning">not applied</span>'
              }`
            : "";
        const lines = String(ai.description || "").split("\n");
        let actionLine = "";
        if (lines.length > 1 && /^Action:/.test(lines[lines.length - 1])) actionLine = lines.pop().replace(/^Action:\s*/, "");
        return `<div><span class="fw-semibold text-capitalize">${escapeHtml(String(ai.status || "analysed").replace(/_/g, " "))}</span> ${action}</div>
            <div class="small text-secondary">${escapeHtml(lines.join(" ").slice(0, 400))}</div>
            ${ai.decision && !num(ai.decision_applied) && actionLine ? `<div class="small text-warning-emphasis">Not applied: ${escapeHtml(actionLine)}</div>` : ""}`;
    }

    // The tenders a keyword scan went through, latest first: # | Page | Tender | Status | AI analysis.
    function scanTableHtml(run, items, aiRun) {
        const runActive = isActive(run);
        const aiByRowId = new Map(
            (aiRun?.ai?.items || []).filter((item) => item.gem_tender_row_id).map((item) => [String(item.gem_tender_row_id), item]),
        );
        const showKeyword = items.length > 1; // runs from before one-scan-per-keyword
        const flat = [];
        for (const item of items) for (const row of item.details?.rows || []) flat.push({ item, row });
        // Rows are stored in crawl order, so reversing puts the latest on top.
        flat.reverse();
        const body = flat
            .map(({ item, row }, index) => {
                const [label, cls] = ROW_STATUS[row.kind] || [row.kind, "text-bg-secondary"];
                const ref = row.row_id
                    ? `<a href="/app/gem-tenders/${encodeURIComponent(row.row_id)}" target="_blank" rel="noopener"><code>${escapeHtml(row.tender_id)}</code></a>`
                    : `<code>${escapeHtml(row.tender_id || "—")}</code>`;
                return `<tr>
                    <td class="text-secondary">${flat.length - index}</td>
                    ${showKeyword ? `<td class="text-nowrap">${escapeHtml(item.label)}</td>` : ""}
                    <td class="text-nowrap">${num(row.page) || "—"}</td>
                    <td class="text-nowrap">${ref}</td>
                    <td><span class="badge ${cls}">${escapeHtml(label)}</span>${
                        row.note ? `<div class="small text-secondary">${escapeHtml(row.note)}</div>` : ""
                    }</td>
                    <td>${aiCellHtml(row, aiByRowId, aiRun, runActive)}</td>
                </tr>`;
            })
            .join("");
        if (!flat.length) {
            const searching = runActive
                ? items.some((item) => item.status === "pending")
                    ? "Waiting for an agent to pick this scan up."
                    : "The agent is searching GeM…"
                : "No tenders found.";
            return `<p class="text-secondary small mb-0">${searching}</p>`;
        }
        return `
        <div class="card border-0 shadow-sm">
            <div class="table-responsive">
                <table class="table table-sm table-hover align-middle mb-0 small">
                    <thead class="table-light"><tr><th>#</th>${showKeyword ? "<th>Keyword</th>" : ""}<th>Page</th><th>Tender</th><th>Status</th><th class="w-50">AI analysis</th></tr></thead>
                    <tbody>${body}</tbody>
                </table>
            </div>
        </div>`;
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
                            <th class="text-end">New</th>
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

        // A GeM keyword scan: the tenders it went through, with the AI result per new tender.
        if (run.scan_type === "date_range") {
            const totalsLine = [
                `Processed <strong>${processedText}</strong>`,
                `New <strong class="text-success">${sum("inserted_count")}</strong>`,
                `Already in DB <strong>${sum("skipped_existing_count")}</strong>`,
                `RA skipped <strong>${sum("skipped_ra_count")}</strong>`,
                `Failed <strong class="${failed ? "text-danger" : ""}">${failed}</strong>`,
            ].join(" · ");
            const decisionLabels = [
                ["out_of_scope", "Out of scope"],
                ["ineligible", "Not eligible"],
                ["eligible", "Eligible"],
                ["probably_eligible", "Probably eligible"],
                ["requires_review", "Requires review"],
                ["in_scope", "In scope"],
            ];
            const decisionCounts = {};
            for (const ai of payload.aiRun?.ai?.items || []) {
                if (ai.decision) decisionCounts[ai.decision] = (decisionCounts[ai.decision] || 0) + 1;
            }
            const aiLine = payload.aiRun
                ? decisionLabels
                      .filter(([key]) => decisionCounts[key] || key !== "in_scope")
                      .map(([key, label]) => `${label} <strong>${decisionCounts[key] || 0}</strong>`)
                      .join(" · ")
                : "";
            const searchError = items.length === 1 && items[0].error_message
                ? `<div class="alert alert-danger small">${escapeHtml(items[0].error_message)}</div>`
                : "";
            return `
            <div class="p-3">
                <div class="small text-secondary ${aiLine ? "mb-1" : "mb-3"}">${totalsLine}</div>
                ${aiLine ? `<div class="small text-secondary mb-3"><span class="fw-semibold">AI:</span> ${aiLine}</div>` : ""}
                ${searchError}
                ${scanTableHtml(run, items, payload.aiRun)}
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
            ["Started", waiting(run) ? "Waiting for an agent" : getReadableDate(DATE_FORMAT, run.started_on) || "—"],
            [
                "Finished",
                waiting(run) && isActive(run)
                    ? "—"
                    : isActive(run)
                      ? "Still running"
                      : getReadableDate(DATE_FORMAT, run.finished_on) || "—",
            ],
            ["Duration", waiting(run) ? "—" : formatDuration(run.duration_seconds)],
            ...(isAiRun(run)
                ? [["Tenders picked", num(run.keyword_count)]]
                : run.keyword
                  ? [["Keyword", run.keyword]]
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
        const footer = stopButton(run) + retryButton(run);
        const signature = title + statusBadge(run) + body + footer;
        if (signature === modalSignature) return;
        modalSignature = signature;
        modalTitle.innerHTML = `${escapeHtml(title)} ${statusBadge(run)}`;
        modalBody.innerHTML = body;
        modalFooter.querySelector("[data-stop-slot]").innerHTML = footer;
    }

    // ---------- render / data ----------

    function renderSelection(runs) {
        const selectCol = document.querySelector(".gem-history-select-col");
        selectCol?.classList.toggle("d-none", !showSelection);
        const stoppableRuns = runs.filter(stoppable);
        const selectAll = document.getElementById("gem-history-select-all");
        if (selectAll) {
            selectAll.disabled = !stoppableRuns.length;
            selectAll.checked = stoppableRuns.length > 0 && stoppableRuns.every((run) => state.selected.has(run.id));
            selectAll.indeterminate = state.selected.size > 0 && !selectAll.checked;
        }
        const stopSelected = document.getElementById("gem-history-stop-selected");
        stopSelected?.classList.toggle("d-none", !showSelection || !stoppableRuns.length);
        const countLabel = document.getElementById("gem-history-selected-count");
        if (countLabel) countLabel.textContent = String(state.selected.size);
        if (stopSelected) stopSelected.disabled = state.selected.size === 0;
    }

    function render() {
        const runs = visibleRuns();
        const hasRuns = runs.length > 0;
        emptyState.classList.toggle("d-none", hasRuns);
        tableWrap.classList.toggle("d-none", !hasRuns);
        const countLabel = document.getElementById("gem-history-count");
        if (countLabel) {
            countLabel.textContent = `${runs.length} run${runs.length === 1 ? "" : "s"}`;
        }

        // Ticks of scans that are no longer stoppable (finished meanwhile) are dropped.
        for (const id of [...state.selected]) {
            const run = runs.find((item) => item.id === id);
            if (!run || !stoppable(run)) state.selected.delete(id);
        }
        renderSelection(runs);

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

    async function retryRun(runId) {
        try {
            const { ok, data } = await apiRequest(`/api/gem-tender-scan-runs/${runId}/retry`, "POST");
            showAlert(alertElement, ok ? data.message || "Retry queued." : data.error || "Failed to retry the scan.", ok ? "success" : "danger");
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to retry the scan.");
        }
        await refresh();
    }

    async function stopSelectedRuns() {
        const ids = [...state.selected];
        if (!ids.length) return;
        const confirmed = await showConfirm({
            title: `Stop ${ids.length} scan${ids.length === 1 ? "" : "s"}?`,
            description:
                "Queued scans stop at once. Running scans end after the tender they are working on. Tenders already added are kept.",
            choices: [
                { label: "Keep running", value: false, variant: "outline-secondary" },
                { label: `Stop ${ids.length} scan${ids.length === 1 ? "" : "s"}`, value: true, variant: "danger" },
            ],
        });
        if (!confirmed) return;
        try {
            const { ok, data } = await apiRequest("/api/gem-tender-scan-runs/stop", "POST", { ids });
            showAlert(alertElement, ok ? data.message || "Scans stopped." : data.error || "Failed to stop the scans.", ok ? "success" : "danger");
            if (ok) state.selected.clear();
        } catch (error) {
            console.error(error);
            showAlert(alertElement, "Failed to stop the scans.");
        }
        await refresh();
    }

    tbody.addEventListener("change", (event) => {
        const box = event.target.closest(".gem-run-select");
        if (!box) return;
        const id = Number(box.dataset.id);
        if (box.checked) state.selected.add(id);
        else state.selected.delete(id);
        renderSelection(visibleRuns());
    });
    document.getElementById("gem-history-select-all")?.addEventListener("change", (event) => {
        for (const run of visibleRuns().filter(stoppable)) {
            if (event.target.checked) state.selected.add(run.id);
            else state.selected.delete(run.id);
        }
        render();
    });
    document.getElementById("gem-history-stop-selected")?.addEventListener("click", stopSelectedRuns);

    tbody.addEventListener("click", (event) => {
        const retryBtn = event.target.closest(".gem-run-retry-btn");
        if (retryBtn) {
            retryRun(Number(retryBtn.dataset.id));
            return;
        }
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
        const retryBtn = event.target.closest(".gem-run-retry-btn");
        if (retryBtn) retryRun(Number(retryBtn.dataset.id));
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
