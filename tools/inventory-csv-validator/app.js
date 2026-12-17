/*
 * Inventory CSV Validator
 * Pre-import lint for inventory CSVs: keys, quantities, locations and totals.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var HEADERS = ["handle", "option1_value", "sku", "location", "on_hand", "committed", "unavailable", "available"];

  var SAMPLE = [
    ["classic-tee-black", "S", "TEE-BLK-S", "Main Warehouse", 42, 0, 0, 42],
    ["classic-tee-black", "M", "TEE-BLK-M", "Main Warehouse", 118, 4, 0, 114],
    ["classic-tee-black", "XL", "", "Main Warehouse", 61, 0, 0, 61],
    ["classic-tee-white", "S", "TEE-WHT-S", "Main Warehouse", 24, 0, 0, 24],
    ["classic-tee-white", "S", "TEE-WHT-S", "Main Warehouse", 31, 0, 0, 31],
    ["classic-tee-white", "M", "TEE-WHT-M", "Main Warehouse", "1,204", 0, 0, 1204],
    ["classic-tee-white", "L", "TEE-WHT-L", "main warehouse", 8, 0, 0, 8],
    ["hoodie-grey", "L", "HD-GRY-L", "Main Warehouse", 14, 3, 1, 12],
    ["cap-olive", "One Size", "CAP-OLV", "Main Warehouse", -2, 0, 0, -2],
  ];

  var WEIGHTS = { E: 10, W: 3, I: 1 };
  var state = { csvText: "" };

  function parseQuantity(raw) {
    var value = raw.trim();
    if (value === "") {
      return { value: null, corrected: null, finding: { rule: "E-03", severity: "E", message: "Quantity is blank." } };
    }
    if (/^-?\d{1,3}(,\d{3})+(\.0+)?$/.test(value)) {
      return {
        value: Number(value.replace(/,/g, "")),
        corrected: value.replace(/,/g, "").replace(/\.0+$/, ""),
        finding: { rule: "E-04", severity: "E", message: '"' + value + '" contains thousands separators; it is text, not a number.' },
      };
    }
    if (/^-?\d+\.0+$/.test(value)) {
      return {
        value: Number(value),
        corrected: value.replace(/\.0+$/, ""),
        finding: { rule: "W-03", severity: "W", message: '"' + value + '" is a whole number written with a decimal.' },
      };
    }
    if (/^-?\d+$/.test(value)) {
      return { value: Number(value), corrected: value };
    }
    if (/^-?\d+\.\d+$/.test(value)) {
      return { value: Number(value), corrected: null, finding: { rule: "E-05", severity: "E", message: '"' + value + '" is not a whole number of units.' } };
    }
    return { value: null, corrected: null, finding: { rule: "E-03", severity: "E", message: '"' + value + '" is not a number.' } };
  }

  function duplicateMessage(skuFallback, values, sameQuantity) {
    if (skuFallback) {
      return sameQuantity
        ? "Duplicate SKU with the same quantity."
        : "Duplicate SKU with different quantities (" + values.join(" vs ") + ").";
    }
    return sameQuantity
      ? "Duplicate variant + location with the same quantity."
      : "Duplicate variant + location with different quantities (" + values.join(" vs ") + ").";
  }

  function analyze(text) {
    var parsed = IX.parseCsv(text);
    var headers = parsed.headers;
    var handleCol = IX.pickColumn(headers, ["handle", "product handle", "product"]);
    var optionCol = IX.pickColumn(headers, ["option1_value", "option1 value", "option", "variant"]);
    var skuCol = IX.pickColumn(headers, ["sku", "variant sku", "item"]);
    var locationCol = IX.pickColumn(headers, ["location", "location name"]);
    var qtyCol = IX.pickColumn(headers, ["on_hand", "on hand", "quantity", "quantity available", "available"]);
    var committedCol = IX.pickColumn(headers, ["committed"]);
    var unavailableCol = IX.pickColumn(headers, ["unavailable"]);
    var availableCol = IX.pickColumn(headers, ["available", "available_quantity"]);

    if (qtyCol === -1) {
      return { error: "The file needs an on_hand (or quantity) column.", rows: [], readiness: 0, findings: [], headers: [] };
    }

    var locationCounts = new Map();
    parsed.rows.forEach(function (cells) {
      var location = IX.readCell(cells, locationCol);
      if (!location) return;
      var lower = location.toLowerCase();
      if (!locationCounts.has(lower)) locationCounts.set(lower, new Map());
      var group = locationCounts.get(lower);
      group.set(location, (group.get(location) || 0) + 1);
    });
    var canonicalLocation = new Map();
    locationCounts.forEach(function (group, lower) {
      var best = Array.from(group.entries()).sort(function (a, b) { return b[1] - a[1]; })[0][0];
      canonicalLocation.set(lower, best);
    });

    var rows = [];
    var keyQuantities = new Map();

    parsed.rows.forEach(function (cells, index) {
      var handle = IX.readCell(cells, handleCol);
      var option = IX.readCell(cells, optionCol);
      var sku = IX.readCell(cells, skuCol);
      var location = IX.readCell(cells, locationCol);
      var rawQuantity = IX.readCell(cells, qtyCol);
      var findings = [];

      if (!handle && !sku && !option) {
        findings.push({ rule: "E-07", severity: "E", message: "No handle, SKU or option value: this row cannot be identified." });
      }
      if (!sku) {
        findings.push({ rule: "W-01", severity: "W", message: "Blank SKU: the row imports but cannot be joined to sales." });
      }

      var quantity = parseQuantity(rawQuantity);
      if (quantity.finding) findings.push(quantity.finding);
      var correctedQuantity = quantity.corrected;

      if (quantity.value !== null && quantity.value < 0) {
        findings.push({ rule: "W-04", severity: "W", message: "Negative quantity: oversold, but valid and preserved." });
      }

      if (location) {
        var canonical = canonicalLocation.get(location.toLowerCase());
        if (canonical && canonical !== location) {
          findings.push({
            rule: "E-08",
            severity: "E",
            message: 'Location "' + location + '" differs only by case from "' + canonical + '".',
          });
        }
      }

      var committed = IX.readCell(cells, committedCol);
      var unavailable = IX.readCell(cells, unavailableCol);
      var available = IX.readCell(cells, availableCol);
      var committedValue = IX.parseNumber(committed);
      var unavailableValue = IX.parseNumber(unavailable);
      var availableValue = IX.parseNumber(available);
      if (availableValue !== null && quantity.value !== null && committedValue !== null && unavailableValue !== null) {
        var expected = quantity.value - committedValue - unavailableValue;
        if (availableValue !== expected) {
          findings.push({
            rule: "W-05",
            severity: "W",
            message: "Available (" + available + ") does not equal on hand − committed − unavailable (" + expected + ").",
          });
        }
      }

      // Duplicate detection uses the variant + location key. When handle,
      // option and location are all blank on a row, fall back to SKU so
      // separate SKUs are not treated as the same variant.
      var hasVariantIdentity = handle !== "" || option !== "" || location !== "";
      var skuFallback = !hasVariantIdentity;
      var key = hasVariantIdentity
        ? handle.toLowerCase() + "|" + option.toLowerCase() + "|" + location.toLowerCase()
        : "sku:" + sku.toLowerCase();
      var bucket = keyQuantities.get(key);
      if (bucket && quantity.value !== null) {
        bucket.push(quantity.value);
        var distinct = new Set(bucket);
        if (distinct.size > 1) {
          findings.push({
            rule: "E-01",
            severity: "E",
            message: duplicateMessage(skuFallback, bucket, false),
          });
        } else {
          findings.push({ rule: "I-01", severity: "I", message: duplicateMessage(skuFallback, bucket, true) });
        }
      } else if (quantity.value !== null) {
        keyQuantities.set(key, [quantity.value]);
      }

      var weight = findings.reduce(function (max, finding) { return Math.max(max, WEIGHTS[finding.severity]); }, 0);
      rows.push({
        rowNumber: index + 2,
        key: key,
        skuFallback: skuFallback,
        handle: handle,
        option: option,
        sku: sku,
        location: location,
        quantity: rawQuantity,
        findings: findings,
        weight: weight,
        correctedRow: cells.map(function (cell, cellIndex) {
          return cellIndex === qtyCol ? (correctedQuantity === null ? rawQuantity : correctedQuantity) : cell;
        }),
      });
    });

    keyQuantities.forEach(function (values, key) {
      if (new Set(values).size <= 1) return;
      rows.forEach(function (row) {
        if (row.key !== key) return;
        if (row.findings.some(function (finding) { return finding.rule === "E-01"; })) return;
        row.findings.push({
          rule: "E-01",
          severity: "E",
          message: duplicateMessage(row.skuFallback, values, false),
        });
        row.weight = Math.max(row.weight, 10);
      });
    });

    var clean = rows.filter(function (row) { return row.weight === 0 || isAutoFixOnly(row); }).length;
    var readiness = rows.length > 0 ? Math.round((clean / rows.length) * 100) : 0;

    var grouped = new Map();
    rows.forEach(function (row) {
      row.findings.forEach(function (finding) {
        var current = grouped.get(finding.rule);
        grouped.set(finding.rule, {
          rule: finding.rule,
          severity: finding.severity,
          count: (current ? current.count : 0) + 1,
          message: finding.message,
        });
      });
    });

    return {
      error: "",
      rows: rows,
      readiness: readiness,
      findings: Array.from(grouped.values()).sort(function (a, b) { return b.count - a.count; }),
      headers: headers,
    };
  }

  function isAutoFixOnly(row) {
    return row.findings.every(function (finding) {
      return finding.rule === "E-04" || finding.rule === "W-03" || finding.severity === "I";
    });
  }

  function hasBlockingError(row) {
    return row.findings.some(function (finding) {
      return finding.severity === "E" && finding.rule !== "E-04";
    });
  }

  function verdictFor(report, blockingErrorRows) {
    if (blockingErrorRows > 0) return report.readiness >= 40 ? "Not ready" : "Do not import";
    if (report.readiness >= 90) return "Ready to import";
    if (report.readiness >= 70) return "Import after review";
    return "Not ready";
  }

  function render() {
    if (!state.csvText.trim()) {
      IX.render(IX.$("#val-error"), "");
      IX.render(IX.$("#val-results"), "");
      return;
    }
    var report = analyze(state.csvText);
    IX.render(IX.$("#val-error"), report.error ? '<p class="banner">' + esc(report.error) + "</p>" : "");
    if (report.error) {
      IX.render(IX.$("#val-results"), "");
      return;
    }

    var errorRows = report.rows.filter(hasBlockingError).length;
    var verdict = verdictFor(report, errorRows);
    var warnRows = report.rows.filter(function (row) {
      return row.findings.some(function (f) { return f.severity === "W"; });
    }).length;
    var infoRows = report.rows.filter(function (row) {
      return row.findings.some(function (f) { return f.severity === "I"; });
    }).length;
    var cleanRows = report.rows.filter(function (row) {
      return row.weight === 0 || isAutoFixOnly(row);
    }).length;

    var receipt =
      '<header class="receiptHead">' +
      '<p class="brand--receipt">CSV Validator</p>' +
      '<p class="meta">Pre-import check · ' + report.rows.length + " rows</p>" +
      "</header>" +
      '<div class="divider"></div>' +
      IX.totals("Verdict", verdict) +
      IX.totals("Readiness", IX.formatNumber(report.readiness, 0) + " / 100") +
      IX.totals("Clean rows", cleanRows + " of " + report.rows.length + " (" + IX.formatPct(report.rows.length ? cleanRows / report.rows.length : 0) + ")") +
      IX.totals("Error rows", String(errorRows), errorRows ? "danger" : "") +
      IX.totals("Warning rows", String(warnRows)) +
      IX.totals("Info rows", String(infoRows)) +
      '<div class="divider"></div>' +
      '<p class="meta">Readiness = clean rows ÷ total rows (rows with only auto-fixable findings count as clean). Error = will fail or corrupt stock; warning = will import but may not be what you meant; info = expected.</p>' +
      '<div class="barcode" aria-hidden="true"></div>';

    var findingsHtml = report.findings.length === 0
      ? IX.emptyState("No findings. The file is clean.")
      : '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
        '<th scope="col">Rule</th><th scope="col">Severity</th><th scope="col" class="num">Rows</th><th scope="col">What it means</th>' +
        "</tr></thead><tbody>" +
        report.findings.map(function (finding) {
          var label = finding.severity === "E" ? "Error" : finding.severity === "W" ? "Warning" : "Info";
          var tone = finding.severity === "E" ? "bad" : finding.severity === "W" ? "warn" : "good";
          return (
            "<tr><td>" + esc(finding.rule) + "</td>" +
            "<td>" + IX.badge(label, tone) + "</td>" +
            '<td class="num">' + finding.count + "</td>" +
            '<td class="wrap">' + esc(finding.message) + "</td></tr>"
          );
        }).join("") +
        "</tbody></table></div>";

    var detailBody = report.rows.slice(0, 100).map(function (row) {
      return (
        "<tr><td>" + row.rowNumber + "</td>" +
        "<td>" + esc(row.handle || "—") + "</td>" +
        "<td>" + esc(row.option || "—") + "</td>" +
        "<td>" + esc(row.sku || "—") + "</td>" +
        "<td>" + esc(row.location || "—") + "</td>" +
        '<td class="num">' + esc(row.quantity || "—") + "</td>" +
        '<td class="wrap">' + (row.findings.length === 0 ? "Clean" : esc(row.findings.map(function (f) { return f.rule; }).join(", "))) + "</td></tr>"
      );
    }).join("");

    var html =
      '<section class="receipt" aria-live="polite" aria-label="Validation verdict">' + receipt + "</section>" +
      '<section class="panel" aria-label="Findings">' +
      '<div class="panelHead"><h2 class="panelTitle">Grouped findings</h2>' +
      '<p class="panelMeta">Every row is listed below</p></div>' +
      findingsHtml +
      '<div class="downloadRow"><button type="button" class="button" id="download-corrected-btn">Download corrected CSV</button></div>' +
      '<p class="help">The corrected file contains clean rows, accepted auto-fixes and rows that carry warnings only. Rows with blocking errors (any error except auto-fixable E-04) are excluded so the file is safe to import as-is.</p>' +
      "</section>" +
      '<section class="panel" aria-label="Row detail">' +
      '<div class="panelHead"><h2 class="panelTitle">Row detail</h2>' +
      '<p class="panelMeta">First 100 rows</p></div>' +
      '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
      '<th scope="col">Row</th><th scope="col">Handle</th><th scope="col">Option</th><th scope="col">SKU</th><th scope="col">Location</th><th scope="col" class="num">On hand</th><th scope="col">Findings</th>' +
      "</tr></thead><tbody>" + detailBody + "</tbody></table></div>" +
      "</section>";

    IX.render(IX.$("#val-results"), html);
    IX.onClick(IX.$("#download-corrected-btn"), function () {
      var safe = report.rows.filter(function (row) { return !hasBlockingError(row); });
      IX.downloadCsv("corrected.csv", report.headers, safe.map(function (row) { return row.correctedRow; }));
    });
  }

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("validator-sample.csv", HEADERS, SAMPLE);
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("validator-template.csv", HEADERS, []);
  });
  IX.onCsvFile("val-file", "val-hint", function (text) {
    state.csvText = text;
    render();
  });

  render();
})();
