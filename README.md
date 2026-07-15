# Recon — Estimator Command Center

Action-first daily operations workspace for a car-dealership collision / body-shop estimator.
Reframes the legacy DMS month-to-date pace report into a command center whose hero is
**Profit Finder** — surfacing recoverable money (missed labor, forgotten parts, refinish
steps, supplements) that estimators leave on the table.

## Run it (HTTP required)

React 18 (UMD) + Babel Standalone, **no build step**. Babel XHR-fetches the `text/babel`
modules, so it must be served over HTTP — opening `index.html` as `file://` will not work.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Architecture

- Single source of mock data: `window.RECON` in `data.jsx` (loads as a plain script first).
- Shared helpers/components attach to `window` (`Icon`, `usd`, `pct`, `Spark`, `Pill`, `stageById`, tweaks helpers…).
- Modules load in the order declared in `index.html`; **preserve that order** and keep
  new shared utilities assigned to `window`.

## Module load order

`data.jsx` (plain) → `components.jsx` → `tweaks-panel.jsx` → `dashboard.jsx` →
`pipeline.jsx` → `customer-drawer.jsx` → `closed-ro.jsx` → `job-drawer.jsx` →
`estimate-catalog.jsx` → `estimate-builder.jsx` → `estimate-ingestion.jsx` →
`views.jsx` → `customer-drawer.jsx` → `closed-ro.jsx` → `job-drawer.jsx` → `estimate-catalog.jsx` → `estimate-builder.jsx` → `estimate-ingestion.jsx` → `profit.jsx` → `reports.jsx` → `cp-tracker.jsx` → `settings.jsx` → `actions.jsx` → `app.jsx`
