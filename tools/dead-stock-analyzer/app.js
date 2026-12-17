/*
 * Dead Stock Analyzer
 * Capital, carrying cost, break-even discount and clearance run-rate for slow stock.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var HEADERS = ["sku", "quantity", "unit_cost", "price", "days_since_last_sale", "units_sold_90d", "age_bucket"];

  var SAMPLE = [
    ["CANDLE-01", 40, 7.5, 26, 212, 0, ""],
    ["BAG-TOT-NAT", 120, 6, 32, 143, 0, ""],
    ["MUG-CER-11", 120, 4.5, 18, 61, 20, ""],
    ["TEE-BLK-M", 120, 8, 28, 1, 180, ""],
    ["CAP-NVY", 60, "", 34, 3, 120, ""],
    ["LAMP-DSK", -2, 31, 89, 9, 60, ""],
    ["BUNDLE-PACK", 80, "", 40, "", "", "90_180"],
  ];

  var BUCKET_DAYS = {
    "0_30": 1,
    "30_60": 31,
    "60_90": 61,
    "90_180": 91,
    "180_plus": 181,
    never_sold: 180,
  };

  var state = { mode: "single", csvText: "" };

  function num(id) {
    return IX.parseNumber(IX.value(id));
  }

  function classify(quantity, days, velocity, excess) {
    if (quantity < 0) return "oversold";
    if (days === null) return "insufficient history";
    if (quantity > 0 && days >= 180) return "dead";
    if (quantity > 0 && days >= 90) return "stuck";
    if (quantity > 0 && velocity !== null && velocity > 0 && excess !== null && excess > 0) return "slowing";
    return "moving";
  }

  function calcRow(row) {
    var velocity = row.unitsSold90 > 0 ? row.unitsSold90 / 90 : null;
    var cover = velocity && row.quantity > 0 ? row.quantity / velocity : null;
    var capital = row.cost === null ? null : Math.max(0, row.quantity) * row.cost;
    var excessUnits = velocity !== null ? Math.max(0, row.quantity - 60 * velocity) : null;
    var excessValue = excessUnits !== null && row.cost !== null ? excessUnits * row.cost : null;
    return {
      velocity: velocity,
      cover: cover,
      capital: capital,
      excessUnits: excessUnits,
      excessValue: excessValue,
      status: classify(row.quantity, row.daysSinceSale, velocity, excessUnits),
      breakEven: row.cost !== null && row.price ? 1 - row.cost / row.price : null,
    };
  }

  function renderSingle() {
    var units = num("dsUnits") || 0;
    var cost = num("dsCost");
    var price = num("dsPrice");
    var daysSince = num("dsDays");
    var unitsSold90 = num("dsSold") || 0;
    var carryingRate = (num("dsCarry") === null ? 25 : num("dsCarry")) / 100;
    var discount = Math.min(Math.max((num("dsDiscount") === null ? 40 : num("dsDiscount")) / 100, 0), 0.9);
    var sellThrough = Math.min(Math.max((num("dsSell") === null ? 60 : num("dsSell")) / 100, 0), 1);

    var velocity = unitsSold90 > 0 ? unitsSold90 / 90 : null;
    var cover = velocity && units > 0 ? units / velocity : null;
    var capital = cost === null ? null : Math.max(0, units) * cost;
    var carryAnnual = capital === null ? null : capital * carryingRate;
    var carryMonthly = carryAnnual === null ? null : carryAnnual / 12;
    var breakEven = cost !== null && price ? 1 - cost / price : null;
    var soldUnits = IX.roundHalfUp(Math.max(0, units) * sellThrough);
    var discountedPrice = price === null ? null : price * (1 - discount);
    var recovery = discountedPrice === null || cost === null ? null : soldUnits * discountedPrice;
    var contribution = recovery === null || cost === null ? null : recovery - soldUnits * cost;
    var residualCapital = cost === null ? null : (Math.max(0, units) - soldUnits) * cost;
    var excess = velocity !== null ? Math.max(0, units - 60 * velocity) : null;
    var band = units < 0
      ? "Oversold"
      : daysSince === null
        ? "Unknown age"
        : daysSince >= 180
          ? "Probable dead stock"
          : daysSince >= 90
            ? "High risk"
            : daysSince >= 60
              ? "Watch"
              : "Selling normally";

    var html =
      '<header class="receiptHead">' +
      '<p class="brand--receipt">Dead Stock</p>' +
      '<p class="meta">Single SKU · days since last sale</p>' +
      "</header>" +
      '<div class="divider"></div>' +
      IX.totals("Risk band", band) +
      IX.totals("Days since last sale", daysSince === null ? "—" : IX.formatNumber(daysSince, 0) + " days") +
      IX.totals("Days of cover", cover === null ? "no sales" : IX.formatNumber(cover, 1) + " days") +
      IX.totals("Excess over 60d cover", excess === null ? "—" : IX.formatNumber(excess, 1) + " units") +
      '<div class="divider"></div>' +
      IX.totals("Capital tied up", IX.formatMoney(capital), capital !== null && capital > 0 ? "danger" : "") +
      IX.totals("Carrying cost / month", IX.formatMoney(carryMonthly)) +
      IX.totals("Carrying cost / year", IX.formatMoney(carryAnnual)) +
      '<div class="divider"></div>' +
      IX.totals("Break-even discount", breakEven === null ? "—" : IX.formatPct(breakEven)) +
      IX.totals("Cost floor", IX.formatMoney(cost)) +
      IX.totals("Discounted price", IX.formatMoney(discountedPrice)) +
      IX.totals("Units sold at that rate", IX.formatNumber(soldUnits, 0)) +
      IX.totals("Cash recovered (est.)", IX.formatMoney(recovery)) +
      IX.totals("Contribution (est.)", IX.formatMoney(contribution), contribution !== null && contribution < 0 ? "danger" : "good") +
      IX.totals("Residual capital", IX.formatMoney(residualCapital)) +
      '<div class="divider"></div>' +
      '<p class="meta">Dead means no observed sale, not worthless. Recovery is gross of fees and shipping. Sell-through is your assumption.</p>' +
      '<div class="barcode" aria-hidden="true"></div>';

    IX.render(IX.$("#ds-receipt"), html);
  }

  function analyzeCatalogue(text) {
    var parsed = IX.parseCsv(text);
    var headers = parsed.headers;
    var skuCol = IX.pickColumn(headers, ["sku", "item", "item code", "product code", "variant sku"]);
    var qtyCol = IX.pickColumn(headers, ["quantity", "qty", "on_hand", "on hand", "stock"]);
    var costCol = IX.pickColumn(headers, ["unit_cost", "unit cost", "cost", "cost per item"]);
    var priceCol = IX.pickColumn(headers, ["price", "unit_price", "unit price", "retail"]);
    var daysCol = IX.pickColumn(headers, ["days_since_last_sale", "days since last sale", "age_days", "days_since_sale"]);
    var soldCol = IX.pickColumn(headers, ["units_sold_90d", "units sold 90d", "units_sold", "units sold"]);
    var bucketCol = IX.pickColumn(headers, ["age_bucket", "aging_bucket", "bucket"]);

    if (skuCol === -1 || qtyCol === -1) {
      return { error: "The file needs a sku column and a quantity column.", rows: [] };
    }

    var rows = [];
    parsed.rows.forEach(function (cells) {
      var sku = IX.readCell(cells, skuCol);
      var qty = IX.parseNumber(IX.readCell(cells, qtyCol));
      if (!sku || qty === null) return;

      var rawDays = IX.readCell(cells, daysCol);
      var bucket = IX.readCell(cells, bucketCol).toLowerCase();
      var days = rawDays ? IX.parseNumber(rawDays) : bucket in BUCKET_DAYS ? BUCKET_DAYS[bucket] : null;
      var row = {
        sku: sku,
        quantity: qty,
        cost: IX.parseNumber(IX.readCell(cells, costCol)),
        price: IX.parseNumber(IX.readCell(cells, priceCol)),
        daysSinceSale: days,
        unitsSold90: IX.parseNumber(IX.readCell(cells, soldCol)) || 0,
      };
      rows.push({ row: row, calc: calcRow(row) });
    });
    return { error: "", rows: rows };
  }

  function renderCatalogue() {
    if (!state.csvText) {
      IX.render(IX.$("#catalogue-error"), "");
      IX.render(IX.$("#catalogue-results"), "");
      return;
    }
    var catalogue = analyzeCatalogue(state.csvText);
    IX.render(IX.$("#catalogue-error"), catalogue.error ? '<p class="banner">' + esc(catalogue.error) + "</p>" : "");
    if (catalogue.error) {
      IX.render(IX.$("#catalogue-results"), "");
      return;
    }

    var sorted = catalogue.rows
      .slice()
      .sort(function (a, b) { return (b.calc.capital === null ? -1 : b.calc.capital) - (a.calc.capital === null ? -1 : a.calc.capital); });
    var deadCapital = catalogue.rows
      .filter(function (item) { return item.calc.status === "dead"; })
      .reduce(function (sum, item) { return sum + (item.calc.capital || 0); }, 0);
    var stuckCapital = catalogue.rows
      .filter(function (item) { return item.calc.status === "stuck"; })
      .reduce(function (sum, item) { return sum + (item.calc.capital || 0); }, 0);
    var excessValue = catalogue.rows.reduce(function (sum, item) { return sum + (item.calc.excessValue || 0); }, 0);
    var decisionCount = catalogue.rows.filter(function (item) {
      return item.calc.status === "dead" || item.calc.status === "stuck" || (item.calc.excessValue || 0) > 0;
    }).length;
    var missingCost = catalogue.rows.filter(function (item) { return item.row.cost === null; }).length;

    var body = sorted.map(function (item) {
      var row = item.row;
      var calc = item.calc;
      return (
        "<tr><td>" + esc(row.sku) + "</td>" +
        "<td>" + esc(calc.status) + "</td>" +
        '<td class="num">' + IX.formatNumber(row.quantity, 0) + "</td>" +
        '<td class="num">' + (row.daysSinceSale === null ? "—" : IX.formatNumber(row.daysSinceSale, 0)) + "</td>" +
        '<td class="num">' + (calc.cover === null ? "—" : IX.formatNumber(calc.cover, 1)) + "</td>" +
        '<td class="num">' + IX.formatMoney(calc.capital) + "</td>" +
        '<td class="num">' + IX.formatMoney(calc.excessValue) + "</td>" +
        '<td class="num">' + (calc.breakEven === null ? "—" : IX.formatPct(calc.breakEven)) + "</td></tr>"
      );
    }).join("");

    var html =
      '<section class="panel" aria-label="Catalogue results">' +
      '<div class="panelHead"><h2 class="panelTitle">Catalogue</h2>' +
      '<p class="panelMeta">' + catalogue.rows.length + " SKUs analysed</p></div>" +
      '<div class="statGrid">' +
      IX.stat("Capital in dead stock", IX.formatMoney(deadCapital), true) +
      IX.stat("Capital stuck", IX.formatMoney(stuckCapital)) +
      IX.stat("Excess over target", IX.formatMoney(excessValue)) +
      IX.stat("Clearance decisions", String(decisionCount)) +
      "</div>" +
      '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
      "<th scope=\"col\">SKU</th><th scope=\"col\">Status</th><th scope=\"col\" class=\"num\">Qty</th><th scope=\"col\" class=\"num\">Days since sale</th><th scope=\"col\" class=\"num\">Cover</th><th scope=\"col\" class=\"num\">Capital</th><th scope=\"col\" class=\"num\">Excess value</th><th scope=\"col\" class=\"num\">Break-even</th>" +
      "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<div class="downloadRow"><button type="button" class="button" id="download-catalogue-btn">Download report CSV</button></div>' +
      '<p class="help">Days since last sale is a proxy for age, not time on hand. Declared buckets are mapped to a representative day for status. ' +
      missingCost + " SKU(s) have no cost; their capital and excess value are excluded.</p>" +
      "</section>";

    IX.render(IX.$("#catalogue-results"), html);
    var button = IX.$("#download-catalogue-btn");
    if (button) {
      IX.onClick(button, function () {
        var headers = [
          "sku", "status", "quantity", "days_since_last_sale", "cover_days",
          "capital", "excess_value", "break_even_discount",
        ];
        var rows = sorted.map(function (item) {
          var calc = item.calc;
          return [
            item.row.sku,
            calc.status,
            item.row.quantity,
            item.row.daysSinceSale === null ? "" : item.row.daysSinceSale,
            calc.cover === null ? "" : calc.cover.toFixed(1),
            calc.capital === null ? "" : calc.capital.toFixed(2),
            calc.excessValue === null ? "" : calc.excessValue.toFixed(2),
            calc.breakEven === null ? "" : calc.breakEven.toFixed(3),
          ];
        });
        IX.downloadCsv("dead-stock-report.csv", headers, rows);
      });
    }
  }

  function render() {
    if (state.mode === "single") renderSingle();
    else renderCatalogue();
  }

  IX.$$(".tab").forEach(function (button) {
    button.addEventListener("click", function () {
      state.mode = button.getAttribute("data-mode");
      IX.$$(".tab").forEach(function (other) {
        other.setAttribute("aria-pressed", String(other === button));
      });
      IX.$("#mode-single").hidden = state.mode !== "single";
      IX.$("#mode-catalogue").hidden = state.mode !== "catalogue";
      render();
    });
  });

  ["dsUnits", "dsCost", "dsPrice", "dsDays", "dsSold", "dsCarry", "dsDiscount", "dsSell"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderSingle);
  });

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("dead-stock-sample.csv", HEADERS, SAMPLE);
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("dead-stock-template.csv", HEADERS, []);
  });
  IX.onCsvFile("ds-file", "ds-hint", function (text) {
    state.csvText = text;
    renderCatalogue();
  });

  render();
})();
