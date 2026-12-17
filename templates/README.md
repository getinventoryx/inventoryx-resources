# InventoryX template files

The downloadable files behind [getinventoryx.com/templates](https://getinventoryx.com/templates), grouped by file type. All sample data is fictional — replace it with your own before using the output for a decision. Nothing here requires an account, a macro or a paid add-on.

## Folders

| Folder | Files | Notes |
|---|---|---|
| [`spreadsheets/`](spreadsheets/) | 9 `.xlsx` workbooks | Excel 2019+ / Microsoft 365 and Google Sheets compatible. Formulas are live; amber cells are inputs. |
| [`documents/`](documents/) | 2 `.docx` documents | Word and Google Docs compatible. |
| [`pdf/`](pdf/) | 2 printable PDFs | Letter size. Print, or fill and sign digitally. |
| [`csv/`](csv/) | 2 `.csv` files + `README.md` | Shopify product/variant and multi-location inventory imports. Read the folder's README before importing. |

## Spreadsheets (XLSX)

| File | What it covers | Live page |
|---|---|---|
| `abc-inventory-analysis.xlsx` | ABC classification by revenue, cumulative share, turnover, GMROI and a suggested control policy | [abc-inventory-analysis](https://getinventoryx.com/template/abc-inventory-analysis) |
| `dead-stock-tracker.xlsx` | Days since last sale, cash tied up, break-even discount and a four-step clearance ladder | [dead-stock-tracker](https://getinventoryx.com/template/dead-stock-tracker) |
| `inventory-count-variance.xlsx` | Count reconciliation with tolerance flags, variance summary and a notes column for investigation | [inventory-count-sheet](https://getinventoryx.com/template/inventory-count-sheet) |
| `inventory-forecasting-spreadsheet.xlsx` | 24-month history → 12-month forecast → three-month replenishment plan | [inventory-forecasting-spreadsheet](https://getinventoryx.com/template/inventory-forecasting-spreadsheet) |
| `multi-location-inventory-tracker.xlsx` | Stock, availability, need and excess by location, plus transfer planner and log | [multi-location-inventory-tracker](https://getinventoryx.com/template/multi-location-inventory-tracker) |
| `purchase-order-template.xlsx` | Print-ready PO with 15 lines, automatic totals and received/rejected/open tracking | [purchase-order-template](https://getinventoryx.com/template/purchase-order-template) |
| `reorder-point-calculator.xlsx` | Single-SKU reorder calculator and a 20-row buying list with MOQ and pack rounding | [reorder-point-calculator](https://getinventoryx.com/template/reorder-point-calculator) |
| `shopify-inventory-control-spreadsheet.xlsx` | Movement ledger, reorder points, aging, ABC analysis and dashboard | [shopify-inventory-control-spreadsheet](https://getinventoryx.com/template/shopify-inventory-control-spreadsheet) |
| `supplier-scorecard.xlsx` | OTIF, rejection rate, lead-time mean/max and gap vs quote, from your PO lines | [supplier-scorecard](https://getinventoryx.com/template/supplier-scorecard) |

## PDFs

| File | What it covers | Live page |
|---|---|---|
| `inventory-audit-checklist.pdf` | Six control areas, 36 questions, Yes/Partial/No scoring, findings and sign-off | [inventory-audit-checklist](https://getinventoryx.com/template/inventory-audit-checklist) |
| `inventory-count-sheet.pdf` | Printable count sheet with blind count, recount, variance summary and sign-off | [inventory-count-sheet](https://getinventoryx.com/template/inventory-count-sheet) |

## Documents (DOCX)

| File | What it covers | Live page |
|---|---|---|
| `inventory-management-sop.docx` | Editable SOP for receiving, storage, fulfilment, transfers, counts and month-end close | [inventory-management-sop](https://getinventoryx.com/template/inventory-management-sop) |
| `supplier-evaluation-form.docx` | Supplier qualification: capability, quality, delivery, terms, risk and weighted decision | [supplier-evaluation-form](https://getinventoryx.com/template/supplier-evaluation-form) |

## CSV

| File | What it covers | Live page |
|---|---|---|
| `shopify-product-import-template.csv` | Current Shopify product/variant columns with six sample variant rows | [shopify-inventory-csv-templates](https://getinventoryx.com/template/shopify-inventory-csv-templates) |
| `shopify-inventory-import-template.csv` | Multi-location inventory columns with `Not stocked` and `On hand (new)` examples | [shopify-inventory-csv-templates](https://getinventoryx.com/template/shopify-inventory-csv-templates) |
| `README.md` | Export-first workflow, column rules, Shopify limits and source date | — |

See [`csv/README.md`](csv/README.md) before importing anything into Shopify.

## Caveats

- Formulas and thresholds are starting points; check them against your own policies.
- Shopify can change its CSV schema. Always export your current data first and test on a development store.
- Dead stock and aging labels are review prompts, not write-down advice.
