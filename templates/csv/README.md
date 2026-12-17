# Shopify CSV import templates

These files are starting points for a Shopify product import and an inventory import. They follow the column names published in Shopify's Help Center in November 2026.

## Files

- `shopify-product-import-template.csv` — product and variant import with six sample variants across three products.
- `shopify-inventory-import-template.csv` — multi-location inventory import with sample rows, including a `Not stocked` example and blank `On hand (new)` rows.

## Before you import

1. Export your current products and inventory from Shopify first. Shopify's own export is the safest source for your exact column set and for the current on-hand values.
2. Test with a small file, ideally on a development store.
3. Back up your product and inventory data before any overwrite.
4. Remove the sample rows. Do not import the sample products into a live store.

## Product CSV notes

- `Title` is required to create a product. `URL handle` is required when you add variants or update products.
- Rows with the same `URL handle` are variants of one product.
- If you include variant-related columns such as SKU, include the option name and value columns too. Missing option data can create a default variant or remove existing variants.
- `Inventory quantity` is for single-location stores. For multiple locations, use the inventory CSV.
- A blank non-required column can overwrite an existing value with blank when you import with "Overwrite products with matching handles". Check the Shopify import options before running the file.
- Shopify may update column names and supported fields. Confirm against the current Help Center page before a large import.

## Inventory CSV notes

- Use `On hand (new)` to set the new quantity. Leave it blank when you do not want to change a row.
- Use whole numbers only. Shopify does not accept fractional quantities.
- `On hand (current)` is a safety check. If it does not match the current value in Shopify, the import can be rejected or flagged.
- Use `Not stocked` for a product that has never been stocked at that location.
- `Location` must match an existing Shopify location exactly, including case.
- `Bin name` is optional. Keep it if you use bin locations.
- `Incoming`, `Unavailable`, `Committed` and `Available` are not editable in the import.
- The inventory CSV must be 15 MB or smaller.

## Recommended workflow with the Shopify Inventory Control Spreadsheet

1. Export products and inventory from Shopify.
2. Clean SKUs and duplicate variants in the exported file.
3. Use the Shopify Inventory Control Spreadsheet to calculate reorder points and identify aging stock.
4. Import only the quantity changes you intend to make, using `On hand (current)` as the safety check.
5. Keep a copy of the file you imported and the date.

## Limitations

- These files do not include every optional Shopify column, and they are not official Shopify files.
- They do not validate your data. A successful import depends on your Shopify plan, location setup and current field rules.
- Product images, metafields, markets and custom fulfilment services are intentionally omitted.

Source: Shopify Help Center, "Using CSV files to import and export products" and "Exporting and importing inventory with a CSV file", accessed 16 November 2026.
