/*
 * Reorder Report
 * Single-SKU and whole-catalogue reorder calculations from sales and stock.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var TEMPLATE_HEADERS = [
    "sku", "units_sold", "window_days", "out_of_stock_days", "on_hand", "on_order",
    "unit_cost", "unit_price", "lead_time_days", "safety_days", "target_cover_days",
    "case_pack", "moq",
  ];

  var SAMPLE_ROWS = [
    ["A-1001", 540, 90, 0, 84, 0, 6.2, 24, 21, 7, 30, 12, 48],
    ["B-2043", 90, 90, 30, 12, 36, 9.4, 38, 30, 10, 45, 6, 24],
    ["C-3312", 1800, 90, 0, 240, 0, 2.1, 9, 14, 5, 60, 50, 100],
    ["D-1180", 0, 90, 0, 60, 0, 3.05, 14, 21, 7, 30, 12, 36],
  ];

  var STATUS_ORDER = ["oversold", "order now", "out", "covered", "no velocity"];
  var refDate = new Date();
  var state = { mode: "single", csvText: "" };

  function calcRow(row) {
    var inStockDays = Math.max(row.windowDays - row.oosDays, 0);
    var velocity = inStockDays > 0 ? row.unitsSold / inStockDays : 0;
    var hasVelocity = velocity > 0;
    var coverDays = hasVelocity ? row.onHand / velocity : null;
    var orderBy = coverDays === null
      ? null
      : IX.addDays(refDate, Math.floor(coverDays) - (row.leadTime + row.safetyDays));
    var lateDays = orderBy === null
      ? null
      : Math.max(0, Math.round((refDate.getTime() - orderBy.getTime()) / 86400000));
    var rop = velocity * (row.leadTime + row.safetyDays);
    var need = velocity * (row.leadTime + row.targetCover + row.safetyDays);
    var rawBuy = need - row.onHand - row.onOrder;
    var pack = row.casePack > 0 ? row.casePack : 1;
    var orderQty = rawBuy > 0 ? Math.max(row.moq, Math.ceil(rawBuy / pack) * pack) : 0;
    var daysShort = coverDays === null ? 0 : Math.max(0, row.leadTime + row.safetyDays - coverDays);
    var shortfallUnits = velocity * daysShort;
    var uncovered = Math.max(0, shortfallUnits - row.onOrder);
    var status = row.onHand < 0
      ? "oversold"
      : !hasVelocity
        ? "no velocity"
        : row.onHand <= 0
          ? "out"
          : orderBy !== null && orderBy <= refDate
            ? "order now"
            : "covered";
    var overageUnits = rawBuy > 0 ? Math.max(0, orderQty - rawBuy) : 0;
    return {
      velocity: velocity,
      coverDays: coverDays,
      orderBy: orderBy,
      lateDays: lateDays,
      rop: rop,
      need: need,
      rawBuy: rawBuy,
      orderQty: orderQty,
      cash: row.unitCost === null ? null : orderQty * row.unitCost,
      revenueAtRisk: row.unitPrice === null ? null : uncovered * row.unitPrice,
      marginAtRisk: row.unitPrice === null || row.unitCost === null ? null : uncovered * (row.unitPrice - row.unitCost),
      overageUnits: overageUnits,
      status: status,
    };
  }

  function num(id) {
    return IX.parseNumber(IX.value(id));
  }

  function readSingleRow() {
    return {
      sku: IX.value("sku") || "SKU",
      unitsSold: IX.numberOr("unitsSold", 0),
      windowDays: IX.numberOr("windowDays", 90),
      oosDays: IX.numberOr("oosDays", 0),
      onHand: IX.numberOr("onHand", 0),
      onOrder: IX.numberOr("onOrder", 0),
      unitCost: num("unitCost"),
      unitPrice: num("unitPrice"),
      leadTime: IX.numberOr("leadTime", 21),
      safetyDays: IX.numberOr("safetyDays", 7),
      targetCover: IX.numberOr("targetCover", 30),
      casePack: IX.numberOr("casePack", 1),
      moq: IX.numberOr("moq", 0),
    };
  }

  function renderSingle() {
    var row = readSingleRow();
    var single = calcRow(row);
    var oversold = row.onHand < 0;
    var coverText = single.coverDays === null
      ? "—"
      : oversold
        ? "0 days (oversold)"
        : single.coverDays > 730
          ? "2 years+"
          : IX.formatNumber(single.coverDays, 1) + " days";
    var orderByText = oversold
      ? "Order immediately"
      : (single.orderBy ? IX.isoDate(single.orderBy) : "—") +
        (single.lateDays ? " (" + single.lateDays + "d late)" : "");

    var html =
      '<header class="receiptHead">' +
      '<p class="brand--receipt">Reorder Report</p>' +
      '<p class="meta">Single SKU · ' + esc(row.sku) + "</p>" +
      "</header>" +
      '<div class="divider"></div>' +
      IX.totals("Status", single.status) +
      IX.totals("Velocity", single.velocity ? IX.formatNumber(single.velocity, 2) + "/day" : "no sales") +
      IX.totals("Days of cover", coverText) +
      IX.totals("Order by", orderByText) +
      '<div class="divider"></div>' +
      IX.totals("Reorder point", IX.formatNumber(single.rop, 0) + " units") +
      IX.totals("Need for lead + cover", IX.formatNumber(single.need, 1) + " units") +
      IX.totals("Raw buy", IX.formatNumber(single.rawBuy, 1) + " units") +
      IX.totals("Order quantity", IX.formatNumber(single.orderQty, 0) + " units", "good") +
      IX.totals("Cash needed (est.)", IX.formatMoney(single.cash)) +
      IX.totals("Revenue at risk (est.)", IX.formatMoney(single.revenueAtRisk), single.revenueAtRisk ? "danger" : "") +
      IX.totals("Margin at risk (est.)", IX.formatMoney(single.marginAtRisk)) +
      IX.totals("Pack / MOQ overage", IX.formatNumber(single.overageUnits, 1) + " units") +
      '<div class="divider"></div>' +
      '<p class="meta">qty = max(0, velocity × (lead + cover + safety) − on hand − on order), rounded to pack, then raised to MOQ. Revenue at risk prices only the uncovered shortfall.</p>' +
      '<div class="barcode" aria-hidden="true"></div>';

    IX.render(IX.$("#reorder-receipt"), html);
  }

  function analyzeBatch(text) {
    var parsed = IX.parseCsv(text);
    var headers = parsed.headers;
    var skuCol = IX.pickColumn(headers, ["sku", "variant sku", "item", "item code", "product code"]);
    var soldCol = IX.pickColumn(headers, ["units_sold", "units sold", "quantity sold", "qty sold"]);
    if (skuCol === -1 || soldCol === -1) {
      return { error: "The file needs a sku column and a units_sold column.", rows: [], skipped: 0, invalidUnits: 0 };
    }

    var windowCol = IX.pickColumn(headers, ["window_days", "window days", "period_days", "period days"]);
    var oosCol = IX.pickColumn(headers, ["out_of_stock_days", "out of stock days", "oos_days", "oos days"]);
    var onHandCol = IX.pickColumn(headers, ["on_hand", "on hand", "stock", "available", "quantity"]);
    var onOrderCol = IX.pickColumn(headers, ["on_order", "on order", "incoming"]);
    var costCol = IX.pickColumn(headers, ["unit_cost", "unit cost", "cost", "cost per item"]);
    var priceCol = IX.pickColumn(headers, ["unit_price", "unit price", "price", "variant price"]);
    var leadCol = IX.pickColumn(headers, ["lead_time_days", "lead time days", "lead time", "lead_time"]);
    var safetyCol = IX.pickColumn(headers, ["safety_days", "safety days"]);
    var coverCol = IX.pickColumn(headers, ["target_cover_days", "target cover days", "target_cover"]);
    var packCol = IX.pickColumn(headers, ["case_pack", "case pack", "pack", "pack size"]);
    var moqCol = IX.pickColumn(headers, ["moq", "minimum order quantity"]);

    var gLead = num("gLead");
    var gSafety = num("gSafety");
    var gCover = num("gCover");
    var gPack = num("gPack");
    var gMoq = num("gMoq");
    var gWindow = num("gWindow");

    var skipped = 0;
    var invalidUnits = 0;
    var rows = [];

    parsed.rows.forEach(function (cells) {
      var sku = IX.readCell(cells, skuCol);
      if (!sku) {
        skipped += 1;
        return;
      }
      var rawUnits = IX.readCell(cells, soldCol);
      var parsedUnits = IX.parseNumber(rawUnits);
      if (rawUnits !== "" && parsedUnits === null) invalidUnits += 1;

      var row = {
        sku: sku,
        unitsSold: parsedUnits === null ? 0 : parsedUnits,
        windowDays: IX.parseNumber(IX.readCell(cells, windowCol)) ?? (gWindow === null ? 90 : gWindow),
        oosDays: IX.parseNumber(IX.readCell(cells, oosCol)) ?? 0,
        onHand: IX.parseNumber(IX.readCell(cells, onHandCol)) ?? 0,
        onOrder: IX.parseNumber(IX.readCell(cells, onOrderCol)) ?? 0,
        unitCost: IX.parseNumber(IX.readCell(cells, costCol)),
        unitPrice: IX.parseNumber(IX.readCell(cells, priceCol)),
        leadTime: IX.parseNumber(IX.readCell(cells, leadCol)) ?? (gLead === null ? 21 : gLead),
        safetyDays: IX.parseNumber(IX.readCell(cells, safetyCol)) ?? (gSafety === null ? 7 : gSafety),
        targetCover: IX.parseNumber(IX.readCell(cells, coverCol)) ?? (gCover === null ? 30 : gCover),
        casePack: IX.parseNumber(IX.readCell(cells, packCol)) ?? (gPack === null ? 1 : gPack),
        moq: IX.parseNumber(IX.readCell(cells, moqCol)) ?? (gMoq === null ? 0 : gMoq),
      };
      rows.push({ row: row, calc: calcRow(row) });
    });

    return { error: "", rows: rows, skipped: skipped, invalidUnits: invalidUnits };
  }

  function sortBuyingList(rows) {
    return rows.slice().sort(function (a, b) {
      var diff = STATUS_ORDER.indexOf(a.calc.status) - STATUS_ORDER.indexOf(b.calc.status);
      return diff !== 0 ? diff : (b.calc.cash || 0) - (a.calc.cash || 0);
    });
  }

  function renderBatch() {
    if (!state.csvText) {
      IX.render(IX.$("#batch-error"), "");
      IX.render(IX.$("#batch-results"), "");
      return;
    }
    var batch = analyzeBatch(state.csvText);
    IX.render(IX.$("#batch-error"), batch.error ? '<p class="banner">' + esc(batch.error) + "</p>" : "");
    if (batch.error) {
      IX.render(IX.$("#batch-results"), "");
      return;
    }

    var sorted = sortBuyingList(batch.rows);
    var body = sorted.map(function (item) {
      var row = item.row;
      var calc = item.calc;
      return (
        "<tr><td>" + esc(row.sku) + "</td>" +
        "<td>" + esc(calc.status) + "</td>" +
        '<td class="num">' + IX.formatNumber(calc.velocity, 2) + "</td>" +
        '<td class="num">' + (calc.coverDays === null || calc.coverDays < 0 ? "—" : IX.formatNumber(calc.coverDays, 1)) + "</td>" +
        "<td>" + (calc.orderBy && calc.coverDays !== null && calc.coverDays >= 0 ? IX.isoDate(calc.orderBy) : "—") + "</td>" +
        '<td class="num">' + IX.formatNumber(calc.orderQty, 0) + "</td>" +
        '<td class="num">' + IX.formatMoney(calc.cash) + "</td>" +
        '<td class="num">' + IX.formatMoney(calc.revenueAtRisk) + "</td></tr>"
      );
    }).join("");

    var help =
      "A row with no sales in the window has no velocity and is listed as no velocity; the tool does not invent demand.";
    if (batch.skipped > 0) help += " " + batch.skipped + " row(s) skipped with no SKU.";
    if (batch.invalidUnits > 0) {
      help += " " + batch.invalidUnits + " row(s) had an unreadable units_sold value and were treated as zero sales.";
    }

    var html =
      '<section class="panel" aria-label="Catalogue results">' +
      '<div class="panelHead"><h2 class="panelTitle">Buying list</h2>' +
      '<p class="panelMeta">' + batch.rows.length + " SKUs · sorted by status then cash</p></div>" +
      (sorted.length === 0
        ? IX.emptyState("No data rows found in the file.")
        : '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
          "<th scope=\"col\">SKU</th><th scope=\"col\">Status</th><th scope=\"col\" class=\"num\">Velocity</th><th scope=\"col\" class=\"num\">Cover</th><th scope=\"col\">Order by</th><th scope=\"col\" class=\"num\">Order</th><th scope=\"col\" class=\"num\">Cash</th><th scope=\"col\" class=\"num\">Risk</th>" +
          "</tr></thead><tbody>" + body + "</tbody></table></div>" +
          '<div class="downloadRow"><button type="button" class="button" id="download-batch-btn">Download report CSV</button></div>' +
          '<p class="help">' + esc(help) + "</p>") +
      "</section>";

    var container = IX.$("#batch-results");
    IX.render(container, html);
    var button = IX.$("#download-batch-btn");
    if (button) {
      IX.onClick(button, function () {
        var headers = [
          "sku", "velocity_per_day", "cover_days", "order_by", "reorder_point",
          "order_quantity", "cash_estimate", "revenue_at_risk", "status",
        ];
        var rows = sortBuyingList(batch.rows).map(function (item) {
          var calc = item.calc;
          return [
            item.row.sku,
            calc.velocity.toFixed(3),
            calc.coverDays === null || calc.coverDays < 0 ? "" : calc.coverDays.toFixed(1),
            calc.orderBy && calc.coverDays !== null && calc.coverDays >= 0 ? IX.isoDate(calc.orderBy) : "",
            calc.rop.toFixed(1),
            calc.orderQty,
            calc.cash === null ? "" : calc.cash.toFixed(2),
            calc.revenueAtRisk === null ? "" : calc.revenueAtRisk.toFixed(2),
            calc.status,
          ];
        });
        IX.downloadCsv("reorder-report.csv", headers, rows);
      });
    }
  }

  function render() {
    if (state.mode === "single") renderSingle();
    else renderBatch();
  }

  IX.$$(".tab").forEach(function (button) {
    button.addEventListener("click", function () {
      state.mode = button.getAttribute("data-mode");
      IX.$$(".tab").forEach(function (other) {
        other.setAttribute("aria-pressed", String(other === button));
      });
      IX.$("#mode-single").hidden = state.mode !== "single";
      IX.$("#mode-batch").hidden = state.mode !== "batch";
      render();
    });
  });

  ["sku", "unitsSold", "windowDays", "oosDays", "onHand", "leadTime", "safetyDays", "targetCover", "onOrder", "casePack", "moq", "unitCost", "unitPrice"].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) node.addEventListener("input", renderSingle);
  });

  ["gLead", "gSafety", "gCover", "gPack", "gMoq", "gWindow"].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) node.addEventListener("input", renderBatch);
  });

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("reorder-sample.csv", TEMPLATE_HEADERS, SAMPLE_ROWS);
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("reorder-template.csv", TEMPLATE_HEADERS, []);
  });
  IX.onCsvFile("reorder-file", "reorder-hint", function (text) {
    state.csvText = text;
    renderBatch();
  });

  render();
})();
