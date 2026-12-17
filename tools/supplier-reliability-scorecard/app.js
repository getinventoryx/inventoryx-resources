/*
 * Supplier Reliability Scorecard
 * Realized lead times, on-time, in-full, OTIF and rejections from receipt lines.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var HEADERS = [
    "supplier", "sku", "qty_ordered", "order_date", "expected_date",
    "received_date", "qty_received", "qty_rejected",
  ];

  var SAMPLE = [
    ["Acme Textiles", "A-1001", 300, "2026-01-05", "2026-02-02", "2026-01-29", 300, 0],
    ["Acme Textiles", "A-1002", 150, "2026-01-05", "2026-02-02", "2026-01-29", 150, 0],
    ["Acme Textiles", "A-1001", 200, "2026-04-20", "2026-05-18", "2026-06-01", 200, 2],
    ["Northline Supply", "B-2043", 500, "2026-06-01", "2026-07-16", "2026-07-12", 480, 39],
    ["Northline Supply", "B-2043", 400, "2026-03-02", "2026-04-02", "2026-03-31", 400, 0],
    ["Midwest Glass", "C-3312", 1000, "2026-02-01", "2026-02-15", "2026-02-14", 1000, 0],
  ];

  var state = { csvText: "" };

  function analyze(source, grace, tolerance) {
    var parsed = IX.parseCsv(source);
    var headers = parsed.headers;
    var supplierCol = IX.pickColumn(headers, ["supplier", "supplier_name", "vendor"]);
    var skuCol = IX.pickColumn(headers, ["sku", "supplier_sku", "item", "item code"]);
    var orderedCol = IX.pickColumn(headers, ["qty_ordered", "quantity_ordered", "ordered_quantity", "ordered"]);
    var orderDateCol = IX.pickColumn(headers, ["order_date", "ordered_date", "purchase_order_ordered_date"]);
    var expectedCol = IX.pickColumn(headers, ["expected_date", "expected_delivery_at", "expected"]);
    var receivedDateCol = IX.pickColumn(headers, ["received_date", "shipment_received_at", "received"]);
    var receivedCol = IX.pickColumn(headers, ["qty_received", "received_quantity", "received"]);
    var rejectedCol = IX.pickColumn(headers, ["qty_rejected", "rejected_quantity", "rejected"]);

    if (supplierCol === -1 || orderDateCol === -1) {
      return { error: "The file needs supplier and order_date columns.", suppliers: [], lines: [], rejectedRows: 0 };
    }

    var graceDays = IX.parseNumber(grace);
    graceDays = graceDays === null ? 0 : graceDays;
    var tolRaw = IX.parseNumber(tolerance);
    var tol = (tolRaw === null ? 0 : tolRaw) / 100;
    var today = new Date();
    var lines = [];
    var rejectedRows = 0;

    parsed.rows.forEach(function (cells) {
      var supplier = IX.readCell(cells, supplierCol);
      var orderDate = IX.parseDate(IX.readCell(cells, orderDateCol));
      var ordered = IX.parseNumber(IX.readCell(cells, orderedCol));
      if (!supplier || !orderDate || ordered === null || ordered <= 0) {
        rejectedRows += 1;
        return;
      }
      var rawExpected = IX.readCell(cells, expectedCol);
      var rawReceived = IX.readCell(cells, receivedDateCol);
      var expected = IX.parseDate(rawExpected);
      var receivedDate = IX.parseDate(rawReceived);
      if ((rawExpected !== "" && expected === null) || (rawReceived !== "" && receivedDate === null)) {
        rejectedRows += 1;
        return;
      }
      if (receivedDate && IX.daysBetween(orderDate, receivedDate) < 0) {
        // A receipt that predates its order is a data error, not a lead time.
        rejectedRows += 1;
        return;
      }
      var received = IX.parseNumber(IX.readCell(cells, receivedCol));
      received = received === null ? 0 : received;
      var rejected = IX.parseNumber(IX.readCell(cells, rejectedCol));
      rejected = rejected === null ? 0 : rejected;
      var leadTime = receivedDate ? IX.daysBetween(orderDate, receivedDate) : null;
      var open = receivedDate === null || received < ordered;
      lines.push({
        supplier: supplier,
        sku: IX.readCell(cells, skuCol) || "—",
        ordered: ordered,
        received: received,
        rejected: rejected,
        orderDate: orderDate,
        expected: expected,
        receivedDate: receivedDate,
        leadTime: leadTime !== null && leadTime >= 0 ? leadTime : null,
        onTime: receivedDate && expected ? IX.daysBetween(expected, receivedDate) <= graceDays : null,
        inFull: receivedDate ? received >= ordered * (1 - tol) : null,
        open: open,
        pastDue: open && expected !== null ? IX.daysBetween(expected, today) > 0 : false,
      });
    });

    var bySupplier = new Map();
    lines.forEach(function (line) {
      var key = line.supplier.trim().replace(/\s+/g, " ");
      if (!bySupplier.has(key)) bySupplier.set(key, []);
      bySupplier.get(key).push(line);
    });

    var suppliers = Array.from(bySupplier.entries()).map(function (entry) {
      var name = entry[0];
      var supplierLines = entry[1];
      var closed = supplierLines.filter(function (line) { return line.leadTime !== null; });
      var leadTimes = closed.map(function (line) { return line.leadTime; });
      var onTimeLines = closed.filter(function (line) { return line.onTime !== null; });
      var inFullLines = closed.filter(function (line) { return line.inFull !== null; });
      var otifLines = closed.filter(function (line) { return line.onTime !== null && line.inFull !== null; });
      var receivedTotal = closed.reduce(function (sum, line) { return sum + line.received; }, 0);
      var rejectedTotal = closed.reduce(function (sum, line) { return sum + line.rejected; }, 0);
      return {
        name: name,
        lines: supplierLines.length,
        closed: closed.length,
        open: supplierLines.filter(function (line) { return line.open; }).length,
        pastDue: supplierLines.filter(function (line) { return line.pastDue; }).length,
        p50: IX.median(leadTimes),
        p80: IX.percentile(leadTimes, 0.8),
        p90: IX.percentile(leadTimes, 0.9),
        mean: IX.mean(leadTimes),
        onTimeRate: onTimeLines.length > 0
          ? onTimeLines.filter(function (line) { return line.onTime; }).length / onTimeLines.length
          : null,
        inFullRate: inFullLines.length > 0
          ? inFullLines.filter(function (line) { return line.inFull; }).length / inFullLines.length
          : null,
        otifRate: otifLines.length > 0
          ? otifLines.filter(function (line) { return line.onTime && line.inFull; }).length / otifLines.length
          : null,
        rejectionRate: receivedTotal > 0 ? rejectedTotal / receivedTotal : null,
      };
    });
    suppliers.sort(function (a, b) { return (b.p80 || 0) - (a.p80 || 0); });
    return { error: "", suppliers: suppliers, lines: lines, rejectedRows: rejectedRows };
  }

  function render() {
    var paste = IX.value("sup-paste");
    var source = state.csvText || paste;
    var empty = !source.trim();
    var report = empty
      ? null
      : analyze(source, IX.value("sup-grace"), IX.value("sup-tol"));

    IX.render(IX.$("#sup-error"), report && report.error ? '<p class="banner">' + esc(report.error) + "</p>" : "");
    if (!report || report.error) {
      IX.render(IX.$("#sup-results"), "");
      return;
    }

    var planned = IX.parseNumber(IX.value("sup-planned"));
    planned = planned === null ? 0 : planned;

    var meta = report.suppliers.length + (report.suppliers.length === 1 ? " supplier" : " suppliers") +
      " · " + report.lines.length + (report.lines.length === 1 ? " line" : " lines") +
      (report.rejectedRows ? " · " + report.rejectedRows + " rejected rows" : "");

    var tableHtml;
    if (report.suppliers.length === 0) {
      tableHtml = IX.emptyState("No suppliers found in the file.");
    } else {
      tableHtml =
        '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
        "<th scope=\"col\">Supplier</th><th scope=\"col\" class=\"num\">Receipts</th><th scope=\"col\" class=\"num\">Median</th><th scope=\"col\" class=\"num\">p80</th><th scope=\"col\" class=\"num\">p90</th>" +
        "<th scope=\"col\" class=\"num\">Gap vs plan</th><th scope=\"col\" class=\"num\">On time</th><th scope=\"col\" class=\"num\">In full</th><th scope=\"col\" class=\"num\">OTIF</th><th scope=\"col\" class=\"num\">Rejected</th><th scope=\"col\" class=\"num\">Outstanding / past due</th>" +
        "</tr></thead><tbody>" +
        report.suppliers.map(function (supplier) {
          var gap = supplier.p80 === null ? null : supplier.p80 - planned;
          return (
            "<tr><td>" + esc(supplier.name) + "</td>" +
            '<td class="num">' + supplier.closed + "</td>" +
            '<td class="num">' + IX.formatNumber(supplier.p50, 1) + "</td>" +
            '<td class="num">' + IX.formatNumber(supplier.p80, 1) + "</td>" +
            '<td class="num">' + IX.formatNumber(supplier.p90, 1) + "</td>" +
            '<td class="num' + (gap !== null && gap > 0 ? " dangerText" : "") + '">' +
            (gap === null ? "—" : (gap > 0 ? "+" : "") + IX.formatNumber(gap, 1)) + "</td>" +
            '<td class="num">' + IX.formatPct(supplier.onTimeRate) + "</td>" +
            '<td class="num">' + IX.formatPct(supplier.inFullRate) + "</td>" +
            '<td class="num">' + IX.formatPct(supplier.otifRate) + "</td>" +
            '<td class="num">' + IX.formatPct(supplier.rejectionRate) + "</td>" +
            '<td class="num">' + supplier.open + " / " + supplier.pastDue + "</td></tr>"
          );
        }).join("") +
        "</tbody></table></div>";
    }

    var detailHtml = report.suppliers.map(function (supplier) {
      var p80 = supplier.p80 === null ? 0 : supplier.p80;
      var max = Math.max(p80, planned, 1);
      var note;
      if (supplier.closed < 8) {
        note = "Only " + supplier.closed + " receipt-dated line(s): not enough to rank.";
      } else if (p80 > planned) {
        note = "Plan on " + IX.formatNumber(p80, 0) + " days, not " + IX.formatNumber(planned, 0) + ", to be covered 8 times out of 10.";
      } else {
        note = "Your plan already covers the 80th percentile of observed receipts.";
      }
      return (
        IX.bar(supplier.name, Math.min(100, (p80 / max) * 100), "p80 " + IX.formatNumber(supplier.p80, 1) + "d", p80 > planned) +
        '<p class="help help--tight" style="margin-bottom:0.5rem">' + esc(note) + "</p>"
      );
    }).join("");

    var html =
      '<section class="panel" aria-label="Supplier table">' +
      '<div class="panelHead"><h2 class="panelTitle">Supplier scorecard</h2>' +
      '<p class="panelMeta">' + esc(meta) + "</p></div>" +
      tableHtml +
      '<p class="help">Percentiles use linear interpolation (the same method as Excel PERCENTILE.INC) on receipt-dated lines. A partially received line has a lead time and also counts as outstanding. A supplier with fewer than 8 receipt-dated lines is an anecdote, not a distribution.</p>' +
      "</section>" +
      '<section class="panel mt" aria-label="Supplier detail">' +
      '<div class="panelHead"><h2 class="panelTitle">Lead time vs plan</h2>' +
      '<p class="panelMeta">Planned lead time ' + IX.formatNumber(planned, 0) + " days</p></div>" +
      detailHtml +
      '<div class="downloadRow"><button type="button" class="button" id="download-report-btn">Download scorecard CSV</button></div>' +
      '<p class="help">Realized lead time is measured from order date to received date. This measures your suppliers against your own receipts, not a market benchmark.</p>' +
      "</section>";

    IX.render(IX.$("#sup-results"), html);
    var button = IX.$("#download-report-btn");
    if (button) {
      IX.onClick(button, function () {
        var csvHeaders = [
          "supplier", "closed_lines", "median_lead_time", "p80_lead_time", "p90_lead_time",
          "on_time_rate", "in_full_rate", "otif_rate", "rejection_rate", "open_lines", "past_due_lines",
        ];
        var body = report.suppliers.map(function (supplier) {
          return [
            supplier.name,
            supplier.closed,
            supplier.p50 === null ? "" : supplier.p50.toFixed(1),
            supplier.p80 === null ? "" : supplier.p80.toFixed(1),
            supplier.p90 === null ? "" : supplier.p90.toFixed(1),
            supplier.onTimeRate === null ? "" : (supplier.onTimeRate * 100).toFixed(1),
            supplier.inFullRate === null ? "" : (supplier.inFullRate * 100).toFixed(1),
            supplier.otifRate === null ? "" : (supplier.otifRate * 100).toFixed(1),
            supplier.rejectionRate === null ? "" : (supplier.rejectionRate * 100).toFixed(1),
            supplier.open,
            supplier.pastDue,
          ];
        });
        IX.downloadCsv("supplier-scorecard.csv", csvHeaders, body);
      });
    }
  }

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("supplier-sample.csv", HEADERS, SAMPLE);
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("supplier-template.csv", HEADERS, []);
  });
  IX.$("#sup-paste").addEventListener("input", function () {
    // Editing the pasted rows takes over from any previously uploaded file.
    IX.cancelCsvFile("sup-file");
    state.csvText = "";
    var hint = IX.$("#sup-hint");
    if (hint) hint.textContent = "No file selected. Using the pasted rows below.";
    render();
  });
  ["sup-planned", "sup-grace", "sup-tol"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", render);
  });
  IX.onCsvFile("sup-file", "sup-hint", function (text) {
    state.csvText = text;
    IX.$("#sup-paste").value = "";
    render();
  });

  render();
})();
