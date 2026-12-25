# saas — codebase rules

## Runtime
- **Bun + Elysia** (ESM-only). Use `Bun.env` not `process.env`. Never CommonJS.
- No unit tests or any other test files. This project does not write tests.

## No migration / one-off scripts
- Never add migration, backfill or one-off `.js` / `.sh` scripts (no `scripts/` folder) and never add data-migration code to `db/`, `services/` or `libs/`.
- Any data migration or cleanup is given to the user as SQL in the chat reply; the user runs it manually.

## Architecture layers
Routes → Services → DB → Libs. SQL only in `db/`. No `executeSQLQuery` in `services/`.

## Naming conventions

| Layer | Add | Get list | Get one | Update | Delete |
|-------|-----|----------|---------|--------|--------|
| services/ | `addX` | `getXs` / `getXsFor…` | `getX` | `updateX` | `deleteX` |
| db/ | `createX` | `getAllXs` | `getXById` | `updateXById` | `deleteXById` |

- Never `listX`, `createX` (service layer), bare `existing` / `updated` as variable names.
- Variable names: `existingX`, `updatedX` (entity-qualified).

## DB rules — SUPER RULE
`generateDBTables()` in `libs/db.js` may only contain:
- `CREATE TABLE IF NOT EXISTS`
- `INSERT IGNORE INTO`

**No `ALTER TABLE`, no `DROP`, no mutations of any kind.**

## Elysia schema rule
Route schemas **must be fully inline** on each route. Never extract a `t.` schema to a shared const.

---

## UI rules — admin pages

### Brand tokens
Canonical values live in `hammerbyte_lints/theme/tokens.css`. The saas copy is `public/app.css`.

| Token | Value |
|-------|-------|
| `--hb-primary` | `#1155cc` |
| `--hb-primary-dark` | `#0d3f9e` |
| `--hb-primary-light` | `#e8eef9` |
| `--hb-ink` | `#16233c` |
| `--hb-muted` | `#5a6a85` |
| `--hb-paper` | `#f3f6fc` |
| `--hb-line` | `#d9e2f1` |
| `--hb-red` | `#e5383b` |

**Never hardcode hex colors in EJS templates.** Use CSS custom properties or Bootstrap semantic classes.

### Page shell
Every admin page:
```html
<main class="hb-main">
    <div class="container hb-page">
```
Narrow form/detail pages add `hb-page--narrow` on the container. Never use `container-fluid` on admin pages.

### Page header
Always use the shared partial — never write `<h1>` directly on admin pages:
```ejs
<%- include('common/page-header', {
    heading: "Page Title",
    breadcrumbs: [
        { href: '/app', label: 'App' },
        { label: 'Current' },
    ],
    actions: '<button ...>Add</button>',
}) %>
```
- Breadcrumbs: required for pages ≥ 2 levels deep.
- Page actions (Add, Export, Filter toggle) always go in the `actions` parameter as an HTML string.

### Filter pattern — two valid variants

**Variant A — primary query filter** (triggers a server-side data reload, e.g. date range):
```html
<div class="card border-0 shadow-sm mb-3">
    <div class="card-body">
        <!-- date inputs, preset chips, Apply button — all in one card -->
    </div>
</div>
```

**Variant B — secondary / client-side filter** (refines already-loaded data):
- Always offcanvas right-side:
```html
<div class="offcanvas offcanvas-end hb-filter-offcanvas" id="X-filters-panel" ...>
    <div class="offcanvas-header border-bottom">...</div>
    <div class="offcanvas-body d-flex flex-column p-0">
        <div class="hb-filter-offcanvas-scroll p-3" id="X-filters-form">
            <!-- filter fields -->
        </div>
        <div class="border-top p-3 d-flex gap-2">
            <!-- Apply / Clear buttons -->
        </div>
    </div>
</div>
```
- Toggle button: always `btn-outline-secondary btn-sm` placed in the page-header `actions` slot.
- Never put secondary filter fields as inline `col-X` rows in the page body outside the offcanvas.

**Variant C — simple search only**: use `<%- include('common/table-filters', {...}) %>`.

### Table shell
Always this exact structure:
```html
<div class="card border-0 shadow-sm">
    <div class="card-body p-0">
        <div class="table-responsive">
            <table class="table table-hover align-middle mb-0">
                <thead class="table-light">
                    <tr>...</tr>
                </thead>
                <tbody>...</tbody>
            </table>
        </div>
    </div>
</div>
```
- Clickable rows: add `hb-row-link` class + `tabindex="0"` + `data-href`.
- Sortable headers: `hb-sortable` + `aria-sort` + `<span class="hb-sort-indicator">` inside th.
- Empty state: `<div class="hb-empty">` inside `card-body` when no rows.

### Input and button sizes
| Context | Size |
|---------|------|
| Filter rows, table toolbars | `form-control-sm` / `form-select-sm` / `btn-sm` |
| Modal forms, detail-page forms | standard (no `-sm`) |

Never mix sm and standard sizes within the same form.

### Buttons
| Purpose | Class |
|---------|-------|
| Primary action (Save, Add, Apply) | `btn-primary` |
| Destructive (Delete, Remove) | `btn-danger` or `btn-outline-danger` |
| Secondary / filter toggle | `btn-outline-secondary` |
| Tertiary / back | `btn-outline-secondary` |

### Modals
- Scrollable modal where the `<form>` wraps header/body/footer: add `hb-modal-scrollable-form` to the `<form>`.
- Global confirm modal: use `#app-confirm-modal` — never create one-off confirm modals.

### Status badges
Use Bootstrap `text-bg-*` utility classes only: `text-bg-primary`, `text-bg-success`, `text-bg-warning`, `text-bg-danger`, `text-bg-secondary`. Never create custom badge colors inline.

---

## Frontend JS rules (public/*.js)

- Use `window.showAlert(alertEl, message, type)` from `utils.js` — never define a local `showAlert`.
- Use `window.hideAlert(alertEl)` — never define a local `hideAlert`.
- Exception: `public/consultation.js` is a public (non-admin) page that does not load `utils.js` — its local alert helpers are legitimate.
- Never use `var` — always `const` / `let`.
- No `String(body.x)` / `Number(body.x)` casts when the Elysia schema already enforces the type.

---

## Multi-product token sharing
The canonical design tokens for all HammerByte products live in:
- `hammerbyte_lints/theme/tokens.css` — Bootstrap / EJS apps
- `hammerbyte_lints/theme/primereact.js` — React / PrimeReact apps (ums, sahas)

When updating brand colors, update `hammerbyte_lints/theme/tokens.css` first, then propagate to `saas/public/app.css`.
