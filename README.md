# InventoryX — Free Inventory Templates & Tools

**InventoryX** builds software for ecommerce inventory work, and publishes free, practical resources for the people who manage stock every day. This repository is that resource library: **13 downloadable templates** and **9 interactive calculators**, all free to use, with no signup and no data leaving your browser.

**Website:** [getinventoryx.com](https://getinventoryx.com) · **Templates:** [getinventoryx.com/templates](https://getinventoryx.com/templates) · **Tools:** [getinventoryx.com/tools](https://getinventoryx.com/tools)

---

## Free inventory tools

Each tool is a standalone static page. Open the local link to run it offline, or use the live page on getinventoryx.com for the same calculator with worked examples and formula notes.

| # | Tool | What it does | Run locally | Live page |
|---|---|---|---|---|
| 01 | Reorder Report | Velocity, days of cover, reorder point, order-by date and pack-rounded quantity for one SKU or a whole CSV catalogue | [Open](tools/reorder-report/index.html) | [Live](https://getinventoryx.com/tool/reorder-report) |
| 02 | Dead Stock Analyzer | Capital tied up, carrying cost, break-even discount and a cost-floored clearance price | [Open](tools/dead-stock-analyzer/index.html) | [Live](https://getinventoryx.com/tool/dead-stock-analyzer) |
| 03 | Inventory Aging Report | Buckets stock into 0–30, 31–60, 61–90, 91–180 and 181+ days, with weighted age and oldest lines | [Open](tools/inventory-aging-report/index.html) | [Live](https://getinventoryx.com/tool/inventory-aging-report) |
| 04 | Inventory Health Check | A 0–100 score across five dimensions, self-reported or computed from a CSV, with a ranked fix list | [Open](tools/inventory-health-check/index.html) | [Live](https://getinventoryx.com/tool/inventory-health-check) |
| 05 | Lost Sales Calculator | Lost units, revenue, margin and ad waste from days out of stock, plus a reorder-earlier view | [Open](tools/lost-sales-calculator/index.html) | [Live](https://getinventoryx.com/tool/lost-sales-calculator) |
| 06 | Supplier Reliability Scorecard | Realized lead time, p80 and p90, on-time, in-full, OTIF and rejection rate from receipt lines | [Open](tools/supplier-reliability-scorecard/index.html) | [Live](https://getinventoryx.com/tool/supplier-reliability-scorecard) |
| 07 | Inventory CSV Validator | Pre-import checks for duplicate keys, text quantities, location mismatches and a readiness score | [Open](tools/inventory-csv-validator/index.html) | [Live](https://getinventoryx.com/tool/inventory-csv-validator) |
| 08 | Clearance Markdown Planner | A dated markdown ladder with a fee-adjusted cost floor, carrying cost and break-even hold | [Open](tools/clearance-markdown-planner/index.html) | [Live](https://getinventoryx.com/tool/clearance-markdown-planner) |
| 09 | Size-Run Purchase Order Planner | Stockout-adjusted size curve split across a buy budget and rounded to case pack and MOQ | [Open](tools/size-run-purchase-order-planner/index.html) | [Live](https://getinventoryx.com/tool/size-run-purchase-order-planner) |

Every tool runs entirely client-side. You can also start at [tools/index.html](tools/index.html) for the full gallery.

## Free inventory templates

Templates are organised by file type under [`templates/`](templates/). Sample data is included in every workbook — replace it with your own before making decisions.

| Template | Format | File | Live page |
|---|---|---|---|
| ABC Inventory Analysis Template | XLSX | [Download](templates/spreadsheets/abc-inventory-analysis.xlsx) | [Page](https://getinventoryx.com/template/abc-inventory-analysis) |
| Dead Stock Tracker | XLSX | [Download](templates/spreadsheets/dead-stock-tracker.xlsx) | [Page](https://getinventoryx.com/template/dead-stock-tracker) |
| Inventory Forecasting Spreadsheet | XLSX | [Download](templates/spreadsheets/inventory-forecasting-spreadsheet.xlsx) | [Page](https://getinventoryx.com/template/inventory-forecasting-spreadsheet) |
| Multi-Location Inventory Tracker | XLSX | [Download](templates/spreadsheets/multi-location-inventory-tracker.xlsx) | [Page](https://getinventoryx.com/template/multi-location-inventory-tracker) |
| Purchase Order Template | XLSX | [Download](templates/spreadsheets/purchase-order-template.xlsx) | [Page](https://getinventoryx.com/template/purchase-order-template) |
| Reorder Point Calculator | XLSX | [Download](templates/spreadsheets/reorder-point-calculator.xlsx) | [Page](https://getinventoryx.com/template/reorder-point-calculator) |
| Shopify Inventory Control Spreadsheet | XLSX | [Download](templates/spreadsheets/shopify-inventory-control-spreadsheet.xlsx) | [Page](https://getinventoryx.com/template/shopify-inventory-control-spreadsheet) |
| Supplier Scorecard & Lead-Time Tracker | XLSX | [Download](templates/spreadsheets/supplier-scorecard.xlsx) | [Page](https://getinventoryx.com/template/supplier-scorecard) |
| Inventory Count Sheet Template | PDF + XLSX | [Count sheet PDF](templates/pdf/inventory-count-sheet.pdf) · [Variance workbook](templates/spreadsheets/inventory-count-variance.xlsx) | [Page](https://getinventoryx.com/template/inventory-count-sheet) |
| Inventory Audit Checklist | PDF | [Download](templates/pdf/inventory-audit-checklist.pdf) | [Page](https://getinventoryx.com/template/inventory-audit-checklist) |
| Inventory Management SOP Template | DOCX | [Download](templates/documents/inventory-management-sop.docx) | [Page](https://getinventoryx.com/template/inventory-management-sop) |
| Supplier Evaluation Form | DOCX | [Download](templates/documents/supplier-evaluation-form.docx) | [Page](https://getinventoryx.com/template/supplier-evaluation-form) |
| Shopify Inventory CSV Templates | CSV | [Product CSV](templates/csv/shopify-product-import-template.csv) · [Inventory CSV](templates/csv/shopify-inventory-import-template.csv) · [Instructions](templates/csv/README.md) | [Page](https://getinventoryx.com/template/shopify-inventory-csv-templates) |

Start at [templates/index.html](templates/index.html) for the browsable gallery.

## How to use this repository

- **Read the templates in a browser:** open [index.html](index.html) locally, or enable GitHub Pages for this repository (Settings → Pages → Deploy from branch → `/ (root)`).
- **Run a tool offline:** open `tools/<tool-name>/index.html` in any modern browser. Each tool is plain HTML, CSS and JavaScript with no build step and no external dependencies. Downloadable sample and blank CSVs are generated inside each CSV-based tool (every tool except the Clearance Markdown Planner, which is form-only).
- **Use a template:** download the file from `templates/` and open it in Excel, Google Sheets, Word, Google Docs or any PDF reader. The Shopify CSV folder includes its own [instructions](templates/csv/README.md).
- **Contribute or reuse:** the tool code is deliberately small and framework-free. `tools/shared/core.js` holds CSV parsing, number/date formatting, statistics and file helpers; `assets/style.css` holds the shared design system. See [`tools/README.md`](tools/README.md) for the architecture and formulas.

## Repository layout

```text
.
├── index.html                  # GitHub Pages landing page
├── assets/
│   └── style.css               # Shared design system for hubs and tools
├── templates/
│   ├── index.html              # Browsable template gallery
│   ├── spreadsheets/           # 9 XLSX workbooks
│   ├── documents/              # 2 DOCX documents
│   ├── pdf/                    # 2 printable PDFs
│   ├── csv/                    # 2 Shopify CSVs + README
│   └── README.md               # Template folder guide
└── tools/
    ├── index.html              # Tools gallery
    ├── README.md               # Tool architecture and formulas
    ├── shared/
    │   └── core.js             # Shared CSV, formatting, statistics and file helpers
    ├── reorder-report/
    ├── dead-stock-analyzer/
    ├── inventory-aging-report/
    ├── inventory-health-check/
    ├── lost-sales-calculator/
    ├── supplier-reliability-scorecard/
    ├── inventory-csv-validator/
    ├── clearance-markdown-planner/
    └── size-run-purchase-order-planner/
```

Each tool folder contains `index.html` (markup and inputs) and `app.js` (calculation and rendering).

## Good to know

- **Nothing is uploaded.** Tools parse your CSV in the browser and never call a server.
- **Sample data is fictional.** Replace the sample rows in templates and CSVs with your own data.
- **Outputs are estimates, not advice.** Tools state their assumptions on the page; they are planning aids, not accounting, legal or audit opinions.
- **Formulas are documented.** Reorder Report, Inventory Health Check and Inventory CSV Validator show their key formulas or weights on the page itself; the full formula set for every tool is in [`tools/README.md`](tools/README.md).

## Contact

Questions, corrections or a template request: [team@getinventoryx.com](mailto:team@getinventoryx.com) or [getinventoryx.com](https://getinventoryx.com).
