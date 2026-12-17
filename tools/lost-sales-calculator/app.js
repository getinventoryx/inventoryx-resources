/*
 * Lost Sales Calculator
 * Stockout loss ledger from in-stock velocity, with an optional reorder-earlier view.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var HEADERS = ["sku", "units_sold", "period_days", "oos_days", "price", "unit_cost", "daily_ad_spend", "capture_rate"];

  var SAMPLE = [
    ["TSHIRT-M-NAVY", 240, 90, 14, 24, 9.5, 12, 100],
    ["TSHIRT-L-NAVY", 210, 90, 0, 24, 9.5, 8, 100],
    ["MUG-CER-11", 20, 90, 22, 18, 4.5, 0, 80],
  ];

  var SINGLE_SKU = "TSHIRT-M-NAVY";
  var CARRY_RATE = 0.25;
  var state = { mode: "single", csvText: "" };

  function num(id) {
    return IX.parseNumber(IX.value(id));
  }

  function calc(row) {
    var inStock = Math.max(0, row.periodDays - row.oosDays);
    var velocity = inStock > 0 ? row.unitsSold / inStock : 0;
    var lostUnits = velocity * row.oosDays * row.capture;
    var lostRevenue = row.price === null ? null : lostUnits * row.price;
    var lostMargin = row.price === null || row.cost === null ? null : lostUnits * (row.price - row.cost);
    var adWaste = row.adSpend * row.oosDays;
    return {
      velocity: velocity,
      lostUnits: lostUnits,
      lostRevenue: lostRevenue,
      lostMargin: lostMargin,
      adWaste: adWaste,
      total: lostRevenue === null ? null : lostRevenue + adWaste,
    };
  }

  function renderSingle() {
    var row = {
      sku: SINGLE_SKU,
      unitsSold: IX.numberOr("lsUnits", 0),
      periodDays: IX.numberOr("lsDays", 90),
      oosDays: IX.numberOr("lsOos", 0),
      price: num("lsPrice"),
      cost: num("lsCost"),
      adSpend: IX.numberOr("lsAd", 0),
      capture: Math.min(Math.max(IX.numberOr("lsCapture", 100) / 100, 0), 1),
    };
    var result = calc(row);
    var leadTime = IX.numberOr("lsLead", 0);
    var earlierDays = Math.min(leadTime, row.oosDays);
    var avoidedUnits = result.velocity * earlierDays * row.capture;
    var avoidedRevenue = row.price === null ? null : avoidedUnits * row.price;
    var extraCarry = row.cost === null ? null : avoidedUnits * row.cost * CARRY_RATE * (leadTime / 365);
    var avoidedMargin = row.price === null || row.cost === null ? null : avoidedUnits * (row.price - row.cost);
    var netBenefit = avoidedMargin === null || extraCarry === null ? null : avoidedMargin - extraCarry;

    var html =
      '<header class="receiptHead">' +
      '<p class="brand--receipt">Lost Sales</p>' +
      '<p class="meta">Single SKU · ' + esc(row.sku) + "</p>" +
      "</header>" +
      '<div class="divider"></div>' +
      IX.totals("In-stock velocity", IX.formatNumber(result.velocity, 3) + "/day") +
      IX.totals("Lost units (est.)", IX.formatNumber(result.lostUnits, 1), "danger") +
      IX.totals("Lost revenue (est.)", IX.formatMoney(result.lostRevenue)) +
      IX.totals("Lost margin (est.)", IX.formatMoney(result.lostMargin)) +
      IX.totals("Ad waste (est.)", IX.formatMoney(result.adWaste)) +
      IX.totals("Total loss (revenue view)", IX.formatMoney(result.total), "danger") +
      '<div class="divider"></div>' +
      '<p class="meta">If you had reordered ' + earlierDays + " days earlier</p>" +
      IX.totals("Units saved (est.)", IX.formatNumber(avoidedUnits, 1)) +
      IX.totals("Revenue avoided (est.)", IX.formatMoney(avoidedRevenue)) +
      IX.totals("Extra carrying cost", IX.formatMoney(extraCarry)) +
      IX.totals("Net margin benefit (est.)", IX.formatMoney(netBenefit), netBenefit !== null && netBenefit < 0 ? "danger" : "good") +
      '<div class="divider"></div>' +
      '<p class="meta">Ad waste uses the spend you supplied, ' + IX.formatMoney(row.adSpend) + "/day, not platform-reported spend. Margin and revenue are alternative views, not additive.</p>" +
      '<div class="barcode" aria-hidden="true"></div>';

    IX.render(IX.$("#ls-receipt"), html);
  }

  function analyzeBatch(text) {
    var parsed = IX.parseCsv(text);
    var headers = parsed.headers;
    var skuCol = IX.pickColumn(headers, ["sku", "item", "item code", "variant sku"]);
    var soldCol = IX.pickColumn(headers, ["units_sold", "units sold", "quantity sold", "qty sold"]);
    if (skuCol === -1 || soldCol === -1) {
      return { error: "The file needs a sku column and a units_sold column.", rows: [] };
    }

    var periodCol = IX.pickColumn(headers, ["period_days", "period days", "window_days", "window days"]);
    var oosCol = IX.pickColumn(headers, ["oos_days", "oos days", "out_of_stock_days", "out of stock days"]);
    var priceCol = IX.pickColumn(headers, ["price", "unit_price", "unit price"]);
    var costCol = IX.pickColumn(headers, ["unit_cost", "unit cost", "cost"]);
    var adCol = IX.pickColumn(headers, ["daily_ad_spend", "daily ad spend", "ad_spend", "ad spend"]);
    var captureCol = IX.pickColumn(headers, ["capture_rate", "capture rate", "capture"]);

    var rows = [];
    parsed.rows.forEach(function (cells) {
      var sku = IX.readCell(cells, skuCol);
      var units = IX.parseNumber(IX.readCell(cells, soldCol));
      if (!sku || units === null) return;
      var rawCapture = IX.parseNumber(IX.readCell(cells, captureCol));
      var periodDays = IX.parseNumber(IX.readCell(cells, periodCol));
      var oosDays = IX.parseNumber(IX.readCell(cells, oosCol));
      var adSpend = IX.parseNumber(IX.readCell(cells, adCol));
      var row = {
        sku: sku,
        unitsSold: units,
        periodDays: periodDays === null ? 90 : periodDays,
        oosDays: oosDays === null ? 0 : oosDays,
        price: IX.parseNumber(IX.readCell(cells, priceCol)),
        cost: IX.parseNumber(IX.readCell(cells, costCol)),
        adSpend: adSpend === null ? 0 : adSpend,
        capture: rawCapture === null ? 1 : Math.min(Math.max(rawCapture / 100, 0), 1),
      };
      rows.push({ row: row, calc: calc(row) });
    });
    return { error: "", rows: rows };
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

    var totals = batch.rows.reduce(function (sum, item) {
      sum.lostUnits += item.calc.lostUnits || 0;
      sum.lostRevenue += item.calc.lostRevenue || 0;
      sum.adWaste += item.calc.adWaste;
      if (item.calc.lostRevenue === null) sum.missingPrice += 1;
      return sum;
    }, { lostUnits: 0, lostRevenue: 0, adWaste: 0, missingPrice: 0 });

    var sorted = batch.rows.slice().sort(function (a, b) { return (b.calc.total || 0) - (a.calc.total || 0); });
    var body = sorted.map(function (item) {
      var r = item.row;
      var c = item.calc;
      return (
        "<tr><td>" + esc(r.sku) + "</td>" +
        '<td class="num">' + IX.formatNumber(c.velocity, 2) + "</td>" +
        '<td class="num">' + IX.formatNumber(c.lostUnits, 1) + "</td>" +
        '<td class="num">' + IX.formatMoney(c.lostRevenue) + "</td>" +
        '<td class="num">' + IX.formatMoney(c.lostMargin) + "</td>" +
        '<td class="num">' + IX.formatMoney(c.adWaste) + "</td>" +
        '<td class="num">' + IX.formatMoney(c.total) + "</td></tr>"
      );
    }).join("");

    var html =
      '<section class="panel" aria-label="Lost sales ledger">' +
      '<div class="panelHead"><h2 class="panelTitle">Stockout ledger</h2>' +
      '<p class="panelMeta">' + batch.rows.length + " SKUs</p></div>" +
      '<div class="statGrid">' +
      IX.stat("Lost units (est.)", IX.formatNumber(totals.lostUnits, 1)) +
      IX.stat("Lost revenue (est.)", IX.formatMoney(totals.lostRevenue), true) +
      IX.stat("Ad waste (est.)", IX.formatMoney(totals.adWaste)) +
      IX.stat("Capture rate", "per row") +
      "</div>" +
      (batch.rows.length === 0
        ? IX.emptyState("No data rows found in the file.")
        : '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
          "<th scope=\"col\">SKU</th><th scope=\"col\" class=\"num\">Velocity</th><th scope=\"col\" class=\"num\">Lost units</th><th scope=\"col\" class=\"num\">Lost revenue</th><th scope=\"col\" class=\"num\">Lost margin</th><th scope=\"col\" class=\"num\">Ad waste</th><th scope=\"col\" class=\"num\">Total</th>" +
          "</tr></thead><tbody>" + body + "</tbody></table></div>" +
          '<div class="downloadRow"><button type="button" class="button" id="download-batch-btn">Download report CSV</button></div>' +
          '<p class="help">Days out of stock are what you supply; without inventory history the tool cannot observe them. Every figure is an estimate, not a platform total.' +
          (totals.missingPrice > 0
            ? " " + totals.missingPrice + " row(s) have no price and are excluded from the dollar totals."
            : "") +
          "</p>") +
      "</section>";

    IX.render(IX.$("#batch-results"), html);
    var button = IX.$("#download-batch-btn");
    if (button) {
      IX.onClick(button, function () {
        var headers = [
          "sku", "velocity_per_day", "lost_units", "lost_revenue",
          "lost_margin", "ad_waste", "total_estimated_loss",
        ];
        var rows = sorted.map(function (item) {
          var c = item.calc;
          return [
            item.row.sku,
            c.velocity === null ? "" : c.velocity.toFixed(3),
            c.lostUnits === null ? "" : c.lostUnits.toFixed(1),
            c.lostRevenue === null ? "" : c.lostRevenue.toFixed(2),
            c.lostMargin === null ? "" : c.lostMargin.toFixed(2),
            c.adWaste.toFixed(2),
            c.total === null ? "" : c.total.toFixed(2),
          ];
        });
        IX.downloadCsv("lost-sales-report.csv", headers, rows);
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

  ["lsUnits", "lsDays", "lsOos", "lsPrice", "lsCost", "lsAd", "lsCapture", "lsLead"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderSingle);
  });

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("lost-sales-sample.csv", HEADERS, SAMPLE);
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("lost-sales-template.csv", HEADERS, []);
  });
  IX.onCsvFile("ls-file", "ls-hint", function (text) {
    state.csvText = text;
    renderBatch();
  });

  render();
})();
