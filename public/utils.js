(() => {
    const DATE_TOKENS = /YYYY|MM|DD|HH|mm|ss/g;
    const CONFIRM_MODAL_ID = "app-confirm-modal";

    function matchWallClock(value) {
        const trimmed = String(value ?? "").trim();
        const dateTimeMatch = trimmed.match(
            /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/,
        );
        if (dateTimeMatch) {
            return {
                YYYY: dateTimeMatch[1],
                MM: dateTimeMatch[2],
                DD: dateTimeMatch[3],
                HH: (dateTimeMatch[4] || "00").padStart(2, "0"),
                mm: (dateTimeMatch[5] || "00").padStart(2, "0"),
                ss: (dateTimeMatch[6] || "00").padStart(2, "0"),
            };
        }

        const monthMatch = trimmed.match(/^(\d{4})-(\d{2})$/);
        if (monthMatch) {
            return {
                YYYY: monthMatch[1],
                MM: monthMatch[2],
                DD: "01",
                HH: "00",
                mm: "00",
                ss: "00",
            };
        }

        // Indian wall-clock: DD/MM/YYYY or DD-MM-YYYY[ HH:mm[:ss]]
        const dayFirstMatch = trimmed.match(
            /^(\d{2})[/-](\d{2})[/-](\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/,
        );
        if (dayFirstMatch) {
            return {
                YYYY: dayFirstMatch[3],
                MM: dayFirstMatch[2],
                DD: dayFirstMatch[1],
                HH: (dayFirstMatch[4] || "00").padStart(2, "0"),
                mm: (dayFirstMatch[5] || "00").padStart(2, "0"),
                ss: (dayFirstMatch[6] || "00").padStart(2, "0"),
            };
        }

        return null;
    }

    function formatParts(format, parts) {
        return format.replace(DATE_TOKENS, (token) => parts[token]);
    }

    function parseToDate(date) {
        if (date == null || date === "") {
            return null;
        }

        if (date instanceof Date) {
            return Number.isNaN(date.getTime()) ? null : date;
        }

        const wallClock = matchWallClock(date);
        if (wallClock) {
            return new Date(
                Number(wallClock.YYYY),
                Number(wallClock.MM) - 1,
                Number(wallClock.DD),
                Number(wallClock.HH),
                Number(wallClock.mm),
                Number(wallClock.ss),
            );
        }

        const parsed = new Date(String(date).trim());
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    function formatDate(format, date) {
        if (date == null || date === "") {
            return "";
        }

        // Keep YYYY-MM-DD[ HH:mm:ss] / datetime-local strings timezone-safe.
        if (typeof date === "string" || typeof date === "number") {
            const wallClock = matchWallClock(date);
            if (wallClock) {
                return formatParts(format, wallClock);
            }
        }

        // Date objects from APIs/DB are wall-clock stored in UTC fields (same as server libs/date.js).
        if (date instanceof Date && !Number.isNaN(date.getTime())) {
            return formatParts(format, {
                YYYY: String(date.getUTCFullYear()),
                MM: `${date.getUTCMonth() + 1}`.padStart(2, "0"),
                DD: `${date.getUTCDate()}`.padStart(2, "0"),
                HH: `${date.getUTCHours()}`.padStart(2, "0"),
                mm: `${date.getUTCMinutes()}`.padStart(2, "0"),
                ss: `${date.getUTCSeconds()}`.padStart(2, "0"),
            });
        }

        const parsed = parseToDate(date);
        if (!parsed) {
            return "";
        }

        return formatParts(format, {
            YYYY: String(parsed.getFullYear()),
            MM: `${parsed.getMonth() + 1}`.padStart(2, "0"),
            DD: `${parsed.getDate()}`.padStart(2, "0"),
            HH: `${parsed.getHours()}`.padStart(2, "0"),
            mm: `${parsed.getMinutes()}`.padStart(2, "0"),
            ss: `${parsed.getSeconds()}`.padStart(2, "0"),
        });
    }

    const IST_TIME_ZONE = "Asia/Kolkata";

    /** Current instant as YYYY-MM-DD HH:mm:ss wall-clock in Asia/Kolkata (IST). */
    window.getIstDateTime = function getIstDateTime(date = new Date()) {
        const instant = date instanceof Date ? date : new Date(date);
        if (Number.isNaN(instant.getTime())) {
            return null;
        }
        const parts = new Intl.DateTimeFormat("en-GB", {
            timeZone: IST_TIME_ZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
        }).formatToParts(instant);
        const valueByType = Object.fromEntries(
            parts
                .filter((part) => part.type !== "literal")
                .map((part) => [part.type, part.value]),
        );
        return `${valueByType.year}-${valueByType.month}-${valueByType.day} ${valueByType.hour}:${valueByType.minute}:${valueByType.second}`;
    };

    /** Current (or given) instant as YYYY-MM-DD in Asia/Kolkata (IST). */
    window.getIstDate = function getIstDate(date = new Date()) {
        return window.getIstDateTime(date)?.slice(0, 10) || null;
    };

    /** Add calendar days to a YYYY-MM-DD key (IST wall-clock; no timezone shift). */
    window.addIstCalendarDays = function addIstCalendarDays(dateKey, days) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ""))) {
            return null;
        }
        const year = Number(dateKey.slice(0, 4));
        const month = Number(dateKey.slice(5, 7));
        const day = Number(dateKey.slice(8, 10));
        const next = new Date(Date.UTC(year, month - 1, day + Number(days || 0)));
        return [
            next.getUTCFullYear(),
            `${next.getUTCMonth() + 1}`.padStart(2, "0"),
            `${next.getUTCDate()}`.padStart(2, "0"),
        ].join("-");
    };

    window.getWritableDate = function getWritableDate(format, date) {
        return formatDate(format, date);
    };

    window.getReadableDate = function getReadableDate(format, date) {
        return formatDate(format, date);
    };

    function getConfirmModalElement() {
        let modalElement = document.getElementById(CONFIRM_MODAL_ID);
        if (modalElement) {
            return modalElement;
        }

        modalElement = document.createElement("div");
        modalElement.id = CONFIRM_MODAL_ID;
        modalElement.className = "modal fade";
        modalElement.tabIndex = -1;
        modalElement.setAttribute("aria-hidden", "true");
        modalElement.dataset.bsBackdrop = "static";
        modalElement.dataset.bsKeyboard = "false";
        modalElement.innerHTML = `
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title" data-confirm-title></h5>
                    </div>
                    <div class="modal-body">
                        <p class="mb-0" data-confirm-description></p>
                    </div>
                    <div class="modal-footer" data-confirm-choices></div>
                </div>
            </div>
        `;
        document.body.appendChild(modalElement);
        return modalElement;
    }

    window.showConfirm = function showConfirm({ title, description, choices }) {
        return new Promise((resolve) => {
            if (!window.bootstrap?.Modal) {
                resolve(window.confirm([title, description].filter(Boolean).join("\n\n")));
                return;
            }

            const modalElement = getConfirmModalElement();
            const titleElement = modalElement.querySelector("[data-confirm-title]");
            const descriptionElement = modalElement.querySelector("[data-confirm-description]");
            const choicesElement = modalElement.querySelector("[data-confirm-choices]");
            const modal = window.bootstrap.Modal.getOrCreateInstance(modalElement);

            titleElement.textContent = title || "";
            descriptionElement.textContent = description || "";
            choicesElement.replaceChildren();

            let settled = false;

            function finish(value) {
                if (settled) {
                    return;
                }
                settled = true;
                modal.hide();
                resolve(value);
            }

            for (const choice of choices || []) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = `btn btn-${choice.variant || "secondary"}`;
                button.textContent = choice.label;
                button.addEventListener("click", () => finish(choice.value));
                choicesElement.appendChild(button);
            }

            const onHidden = () => {
                modalElement.removeEventListener("hidden.bs.modal", onHidden);
                if (!settled) {
                    settled = true;
                    resolve(null);
                }
            };

            modalElement.addEventListener("hidden.bs.modal", onHidden);
            modal.show();
        });
    };

    document.querySelectorAll("[data-readable-date]").forEach((element) => {
        const format = element.dataset.dateFormat || "DD/MM/YYYY HH:mm:ss";
        element.textContent = getReadableDate(format, element.dataset.readableDate) || "-";
    });

    function hydrateDateLikeInput(element, displayFormat) {
        const raw = element.dataset.dateValue || element.value;
        const display = getReadableDate(displayFormat, raw);
        if (display) {
            element.value = display;
        }

        element.addEventListener("blur", () => {
            const normalizedDisplay = getReadableDate(displayFormat, element.value);
            if (normalizedDisplay) {
                element.value = normalizedDisplay;
            }
        });

        const form = element.closest("form");
        if (!form || form.dataset.dateNormalizeBound === "1") {
            return;
        }
        form.dataset.dateNormalizeBound = "1";
        form.addEventListener("submit", () => {
            form.querySelectorAll(".js-date-input").forEach((input) => {
                const iso = getWritableDate("YYYY-MM-DD", input.value);
                if (iso) input.value = iso;
            });
            form.querySelectorAll(".js-datetime-input").forEach((input) => {
                const iso = getWritableDate("YYYY-MM-DD HH:mm:ss", input.value);
                if (iso) input.value = iso;
            });
        });
    }

    document.querySelectorAll(".js-date-input").forEach((element) => {
        hydrateDateLikeInput(element, "DD/MM/YYYY");
    });

    document.querySelectorAll(".js-datetime-input").forEach((element) => {
        hydrateDateLikeInput(element, "DD/MM/YYYY HH:mm");
    });

    window.hasRequiredAuthority = function hasRequiredAuthority(requiredAuthority) {
        const authorities = Array.isArray(window.__AUTHORITIES__) ? window.__AUTHORITIES__ : [];
        return authorities.includes(requiredAuthority);
    };

    window.getMaxUploadBytes = function getMaxUploadBytes() {
        const fromWindow = Number(window.__MAX_REQUEST_BODY_SIZE__);
        if (Number.isFinite(fromWindow) && fromWindow > 0) {
            return fromWindow;
        }
        return 1536 * 1024 * 1024;
    };

    window.formatUploadBytes = function formatUploadBytes(bytes) {
        const value = Number(bytes || 0);
        if (!(value >= 0)) return "0 B";
        const gb = value / 1024 ** 3;
        if (gb >= 1) {
            return `${gb >= 10 ? gb.toFixed(0) : gb.toFixed(1)} GB`;
        }
        const mb = value / 1024 ** 2;
        if (mb >= 1) {
            return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
        }
        const kb = value / 1024;
        if (kb >= 1) {
            return `${kb >= 10 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
        }
        return `${Math.round(value)} B`;
    };

    /** Returns { ok: true } or { ok: false, error } if any file exceeds the server upload limit. */
    window.validateUploadFiles = function validateUploadFiles(files) {
        const list = Array.isArray(files) ? files : files ? [files] : [];
        const maxBytes = window.getMaxUploadBytes();
        for (const file of list) {
            if (!file) continue;
            const size = Number(file.size || 0);
            if (size > maxBytes) {
                const name = file.name || "File";
                return {
                    ok: false,
                    error: `"${name}" is ${window.formatUploadBytes(size)}. Maximum upload size is ${window.formatUploadBytes(maxBytes)}.`,
                };
            }
        }
        return { ok: true };
    };

    function formatLocalDateKey(date) {
        return [
            date.getFullYear(),
            `${date.getMonth() + 1}`.padStart(2, "0"),
            `${date.getDate()}`.padStart(2, "0"),
        ].join("-");
    }

    /** Monday YYYY-MM-DD for the week containing value. Weeks are Mon–Sun. */
    window.getMondayDate = function getMondayDate(value) {
        const source = value ?? new Date();
        const dateKey =
            typeof source === "string" || typeof source === "number"
                ? getWritableDate("YYYY-MM-DD", source)
                : window.getIstDate?.(source instanceof Date ? source : new Date()) ||
                  formatLocalDateKey(source instanceof Date ? source : new Date());
        if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
            return null;
        }
        const year = Number(dateKey.slice(0, 4));
        const month = Number(dateKey.slice(5, 7));
        const day = Number(dateKey.slice(8, 10));
        const date = new Date(year, month - 1, day);
        const weekday = date.getDay();
        const offset = weekday === 0 ? -6 : 1 - weekday;
        date.setDate(date.getDate() + offset);
        return formatLocalDateKey(date);
    };

    window.getSundayDate = function getSundayDate(mondayValue) {
        const mondayKey = window.getMondayDate(mondayValue);
        if (!mondayKey) {
            return null;
        }
        const year = Number(mondayKey.slice(0, 4));
        const month = Number(mondayKey.slice(5, 7));
        const day = Number(mondayKey.slice(8, 10));
        const date = new Date(year, month - 1, day);
        date.setDate(date.getDate() + 6);
        return formatLocalDateKey(date);
    };

    window.showAlert = function showAlert(element, message, type = "danger") {
        if (!element) {
            return;
        }
        element.className = `alert alert-${type}`;
        element.textContent = message || "";
        element.classList.remove("d-none");
    };

    window.hideAlert = function hideAlert(element) {
        if (!element) {
            return;
        }
        element.classList.add("d-none");
        element.textContent = "";
    };

    window.escapeHtml = function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    };

    window.bindTableRowNavigation = function bindTableRowNavigation(root = document) {
        const scope = typeof root === "string" ? document.querySelector(root) : root;
        if (!scope) {
            return;
        }

        function navigateFromRow(row) {
            const href = row?.dataset?.href;
            if (href) {
                window.location.href = href;
            }
        }

        scope.querySelectorAll("tr[data-href], .hb-row-link[data-href]").forEach((row) => {
            row.classList.add("hb-row-link");
            if (!row.hasAttribute("tabindex")) {
                row.setAttribute("tabindex", "0");
            }
            if (!row.hasAttribute("role")) {
                row.setAttribute("role", "link");
            }
        });

        scope.addEventListener("click", (event) => {
            const ignore = event.target.closest(
                "a, button, input, select, textarea, label, .hb-icon-actions, .dropdown",
            );
            if (ignore) {
                return;
            }
            const row = event.target.closest("tr[data-href], .hb-row-link[data-href]");
            if (!row || !scope.contains(row)) {
                return;
            }
            navigateFromRow(row);
        });

        scope.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") {
                return;
            }
            const row = event.target.closest("tr[data-href], .hb-row-link[data-href]");
            if (!row || !scope.contains(row) || event.target !== row) {
                return;
            }
            event.preventDefault();
            navigateFromRow(row);
        });
    };

    window.bindClientSearch = function bindClientSearch({
        input,
        rows,
        emptyElement = null,
        tableWrap = null,
        getText = null,
        onFilter = null,
    } = {}) {
        const searchInput =
            typeof input === "string" ? document.querySelector(input) : input;
        const rowList =
            typeof rows === "string"
                ? Array.from(document.querySelectorAll(rows))
                : Array.from(rows || []);
        if (!searchInput || !rowList.length) {
            return () => {};
        }

        const emptyNode =
            typeof emptyElement === "string"
                ? document.querySelector(emptyElement)
                : emptyElement;
        const wrapNode =
            typeof tableWrap === "string" ? document.querySelector(tableWrap) : tableWrap;

        function applyFilter() {
            const query = String(searchInput.value || "")
                .trim()
                .toLowerCase();
            let visibleCount = 0;
            rowList.forEach((row) => {
                const haystack = getText
                    ? String(getText(row) || "").toLowerCase()
                    : row.textContent.toLowerCase();
                const match = !query || haystack.includes(query);
                row.classList.toggle("d-none", !match);
                if (match) {
                    visibleCount += 1;
                }
            });
            if (emptyNode) {
                emptyNode.classList.toggle("d-none", visibleCount > 0);
            }
            if (wrapNode) {
                wrapNode.classList.toggle("d-none", visibleCount === 0);
            }
            if (typeof onFilter === "function") {
                onFilter({ query, visibleCount, total: rowList.length });
            }
        }

        searchInput.addEventListener("input", applyFilter);
        applyFilter();
        return applyFilter;
    };

    window.bindSortableHeaders = function bindSortableHeaders({
        table,
        getValue,
        onSort = null,
    } = {}) {
        const tableElement =
            typeof table === "string" ? document.querySelector(table) : table;
        if (!tableElement) {
            return;
        }
        const headers = tableElement.querySelectorAll("th[data-sort-key], th.hb-sortable");
        if (!headers.length) {
            return;
        }

        headers.forEach((header) => {
            header.classList.add("hb-sortable");
            if (!header.querySelector(".hb-sort-indicator")) {
                const indicator = document.createElement("span");
                indicator.className = "hb-sort-indicator";
                indicator.setAttribute("aria-hidden", "true");
                header.appendChild(indicator);
            }
            if (!header.getAttribute("aria-sort")) {
                header.setAttribute("aria-sort", "none");
            }

            header.addEventListener("click", () => {
                const sortKey = header.dataset.sortKey;
                if (!sortKey) {
                    return;
                }
                const current = header.getAttribute("aria-sort");
                const next =
                    current === "ascending"
                        ? "descending"
                        : current === "descending"
                          ? "ascending"
                          : "ascending";
                headers.forEach((other) => {
                    if (other !== header) {
                        other.setAttribute("aria-sort", "none");
                    }
                });
                header.setAttribute("aria-sort", next);
                const tbody = tableElement.tBodies[0];
                if (!tbody) {
                    return;
                }
                const rows = Array.from(tbody.rows);
                const direction = next === "ascending" ? 1 : -1;
                rows.sort((left, right) => {
                    const leftValue = getValue
                        ? getValue(left, sortKey)
                        : left.dataset[sortKey] ?? left.textContent;
                    const rightValue = getValue
                        ? getValue(right, sortKey)
                        : right.dataset[sortKey] ?? right.textContent;
                    if (leftValue == null && rightValue == null) {
                        return 0;
                    }
                    if (leftValue == null) {
                        return 1;
                    }
                    if (rightValue == null) {
                        return -1;
                    }
                    const leftNumber = Number(leftValue);
                    const rightNumber = Number(rightValue);
                    if (
                        Number.isFinite(leftNumber) &&
                        Number.isFinite(rightNumber) &&
                        String(leftValue).trim() !== "" &&
                        String(rightValue).trim() !== ""
                    ) {
                        return (leftNumber - rightNumber) * direction;
                    }
                    return (
                        String(leftValue).localeCompare(String(rightValue), undefined, {
                            numeric: true,
                            sensitivity: "base",
                        }) * direction
                    );
                });
                rows.forEach((row) => tbody.appendChild(row));
                if (typeof onSort === "function") {
                    onSort({ sortKey, direction: next });
                }
            });
        });
    };

    window.HB_ICON_PENCIL =
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true"><path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-10 10a.5.5 0 0 1-.168.11l-5 2a.5.5 0 0 1-.65-.65l2-5a.5.5 0 0 1 .11-.168zM11.207 2.5 13.5 4.793 14.793 3.5 12.5 1.207zm1.586 3L10.5 3.207 4 9.707V10h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.293zm-9.761 5.175-.106.106-1.528 3.821 3.821-1.528.106-.106A.5.5 0 0 1 5 12.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.468-.325"/></svg>';
    window.HB_ICON_TRASH =
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z"/><path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4zM2.5 3h11V2h-11z"/></svg>';
    window.HB_ICON_EYE =
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true"><path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8M1.173 8a13 13 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5s3.879 1.168 5.168 2.457A13 13 0 0 1 14.828 8q-.086.13-.195.288c-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5s-3.879-1.168-5.168-2.457A13 13 0 0 1 1.172 8z"/><path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0"/></svg>';

    window.renderIconActionsHtml = function renderIconActionsHtml({
        edit = true,
        deleteAction = true,
        view = false,
        editClass = "hb-edit-btn",
        deleteClass = "hb-delete-btn",
        viewClass = "hb-view-btn",
        viewHref = "",
        editHref = "",
        editTitle = "Edit",
        deleteTitle = "Delete",
        viewTitle = "View",
        editAttrs = "",
        deleteAttrs = "",
        viewAttrs = "",
        viewTarget = "",
        viewRel = "",
    } = {}) {
        const parts = [];
        if (view && viewHref) {
            parts.push(
                `<a href="${viewHref}" class="btn btn-sm btn-outline-primary hb-icon-btn ${viewClass}" title="${window.escapeHtml(viewTitle)}" aria-label="${window.escapeHtml(viewTitle)}"${viewTarget ? ` target="${window.escapeHtml(viewTarget)}"` : ""}${viewRel ? ` rel="${window.escapeHtml(viewRel)}"` : ""} ${viewAttrs}>${window.HB_ICON_EYE}</a>`,
            );
        } else if (view) {
            parts.push(
                `<button type="button" class="btn btn-sm btn-outline-primary hb-icon-btn ${viewClass}" title="${window.escapeHtml(viewTitle)}" aria-label="${window.escapeHtml(viewTitle)}" ${viewAttrs}>${window.HB_ICON_EYE}</button>`,
            );
        }
        if (edit && editHref) {
            parts.push(
                `<a href="${editHref}" class="btn btn-sm btn-outline-secondary hb-icon-btn ${editClass}" title="${window.escapeHtml(editTitle)}" aria-label="${window.escapeHtml(editTitle)}" ${editAttrs}>${window.HB_ICON_PENCIL}</a>`,
            );
        } else if (edit) {
            parts.push(
                `<button type="button" class="btn btn-sm btn-outline-secondary hb-icon-btn ${editClass}" title="${window.escapeHtml(editTitle)}" aria-label="${window.escapeHtml(editTitle)}" ${editAttrs}>${window.HB_ICON_PENCIL}</button>`,
            );
        }
        if (deleteAction) {
            parts.push(
                `<button type="button" class="btn btn-sm btn-outline-danger hb-icon-btn ${deleteClass}" title="${window.escapeHtml(deleteTitle)}" aria-label="${window.escapeHtml(deleteTitle)}" ${deleteAttrs}>${window.HB_ICON_TRASH}</button>`,
            );
        }
        return `<div class="d-inline-flex gap-1 justify-content-end hb-icon-actions">${parts.join("")}</div>`;
    };

    window.renderCommentItem = function renderCommentItem({
        id,
        author,
        createdOn,
        body,
        itemClass = "hb-comment-item",
        editBtnClass = "hb-comment-edit-btn",
        deleteBtnClass = "hb-comment-delete-btn",
        canManage = false,
    } = {}) {
        const createdLabel = createdOn
            ? window.getReadableDate("DD/MM/YYYY HH:mm", createdOn) || createdOn
            : "";
        const manageHtml = canManage
            ? window.renderIconActionsHtml({
                  editClass: editBtnClass,
                  deleteClass: deleteBtnClass,
              })
            : "";
        return `
            <li class="list-group-item px-0 ${itemClass}" data-id="${window.escapeHtml(id)}">
                <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <p class="hb-comment-meta mb-0">
                        <strong>${window.escapeHtml(author || "User")}</strong>
                        ${createdLabel ? ` · <span>${window.escapeHtml(createdLabel)}</span>` : ""}
                    </p>
                    ${manageHtml}
                </div>
                <p class="mb-0 hb-comment-body">${window.escapeHtml(body || "")}</p>
            </li>
        `;
    };

    document.addEventListener("DOMContentLoaded", () => {
        window.bindTableRowNavigation(document);
    });

    window.startOfIndianQuarterKey = function startOfIndianQuarterKey(dateKey) {
        const year = Number(dateKey.slice(0, 4));
        const month = Number(dateKey.slice(5, 7));
        if (month <= 3) return `${year}-01-01`;
        if (month <= 6) return `${year}-04-01`;
        if (month <= 9) return `${year}-07-01`;
        return `${year}-10-01`;
    };

    window.endOfIndianQuarterKey = function endOfIndianQuarterKey(dateKey) {
        const year = Number(dateKey.slice(0, 4));
        const month = Number(dateKey.slice(5, 7));
        if (month <= 3) return `${year}-03-31`;
        if (month <= 6) return `${year}-06-30`;
        if (month <= 9) return `${year}-09-30`;
        return `${year}-12-31`;
    };

    window.createFilterStore = function createFilterStore(storageKey) {
        return {
            readStoredFilters() {
                try {
                    const raw = window.localStorage.getItem(storageKey);
                    if (!raw) return null;
                    const parsed = JSON.parse(raw);
                    return parsed && typeof parsed === "object" ? parsed : null;
                } catch (error) {
                    return null;
                }
            },
            writeStoredFilters(filters) {
                try {
                    window.localStorage.setItem(storageKey, JSON.stringify(filters));
                } catch (error) {
                    console.error(error);
                }
            },
        };
    };

    window.createUploadProgress = function createUploadProgress() {
        const progressWrap = document.getElementById("document-upload-progress");
        const progressBar = document.getElementById("document-upload-bar");
        const progressBarHost = document.getElementById("document-upload-progressbar");
        const progressStatus = document.getElementById("document-upload-status");
        const progressPercent = document.getElementById("document-upload-percent");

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
                    const percent = (event.loaded / event.total) * 100;
                    setUploadProgress(percent, "Uploading…");
                });

                xhr.upload.addEventListener("load", () => {
                    setUploadProgress(100, "Processing…");
                });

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

        return { setUploadProgress, hideUploadProgress, uploadWithProgress };
    };
})();
