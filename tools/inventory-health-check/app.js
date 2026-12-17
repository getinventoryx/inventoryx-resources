/*
 * Inventory Health Check
 * A five-dimension 0–100 score, either self-reported or computed from a CSV.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var HEADERS = ["sku", "on_hand", "available", "on_order", "unit_cost", "price", "units_sold_90d", "days_since_last_sale"];

  var SAMPLE = [
    ["TEE-BLK-M", 120, 116, 0, 8, 28, 180, 1],
    ["TEE-BLK-L", 40, 36, 0, 8, 28, 210, 0],
    ["HOOD-GRY-M", 43, 43, 0, 22, 64, 96, 12],
    ["MUG-CER-11", 120, 120, 0, 4.5, 18, 20, 61],
    ["BAG-TOT-NAT", 120, 120, 0, 6, 32, 6, 143],
    ["CANDLE-01", 40, 40, 0, 7.5, 26, 0, 212],
    ["SOCKS-3PK", 28, 28, 0, 5, 22, 45, 24],
    ["CAP-NVY", 60, 60, 0, "", 34, 120, 3],
    ["LAMP-DSK", -2, -2, 0, 31, 89, 60, 9],
  ];

  var state = { mode: "quick", csvText: "" };

  function dimensionScore(metric, healthy, failing) {
    return IX.clamp(100 * (1 - (metric - healthy) / (failing - healthy)), 0, 100);
  }

  function bandFor(score) {
    if (score >= 85) return "Strong";
    if (score >= 70) return "Fair";
    if (score >= 50) return "Watch";
    if (score >= 30) return "At risk";
    return "Critical";
  }

  function weightedScore(dims) {
    var totalWeight = dims.reduce(function (sum, dim) { return sum + dim.weight; }, 0);
    return dims.reduce(function (sum, dim) { return sum + dim.score * dim.weight; }, 0) / totalWeight;
  }

  function value(id) {
    return Number(IX.value(id));
  }

  function quickDims() {
    return [
      {
        key: "stockout",
        label: "Stockout risk",
        weight: 30,
        score: (value("hcRevenue") + value("hcCover")) / 2,
      },
      {
        key: "aged",
        label: "Aged / excess cash",
        weight: 25,
        score: (value("hcAged") + value("hcDead")) / 2,
      },
      {
        key: "coverage",
        label: "Reorder coverage",
        weight: 20,
        score: value("hcCoverage"),
      },
      {
        key: "data",
        label: "Data quality",
        weight: 15,
        score: (value("hcCost") + value("hcDup") + value("hcData")) / 3,
      },
      {
        key: "concentration",
        label: "Concentration",
        weight: 10,
        score: value("hcConc"),
      },
    ];
  }

  function renderQuick() {
    var dims = quickDims();
    var score = weightedScore(dims);
    var band = bandFor(score);
    var bars = dims.map(function (dim) {
      return IX.bar(dim.label, dim.score, IX.formatNumber(dim.score, 0), dim.score < 50);
    }).join("");

    var html =
      '<header class="receiptHead">' +
      '<p class="brand--receipt">Health Check</p>' +
      '<p class="meta">Self-reported · not data-verified</p>' +
      "</header>" +
      '<div class="divider"></div>' +
      IX.totals("Score", IX.formatNumber(score, 0) + " / 100") +
      IX.totals("Band", band, score >= 70 ? "good" : "danger") +
      '<div class="divider"></div>' +
      bars +
      '<div class="divider"></div>' +
      '<details class="explain"><summary>How this score is calculated</summary>' +
      '<p class="explainBody">Each dimension is scored 0–100 and combined with published weights: stockout risk 30%, aged/excess cash 25%, reorder coverage 20%, data quality 15%, concentration 10%. Bands: 85–100 Strong, 70–84 Fair, 50–69 Watch, 30–49 At risk, 0–29 Critical. This is a classification, not an audit or a benchmark.</p>' +
      "</details>" +
      '<div class="barcode" aria-hidden="true"></div>';

    IX.render(IX.$("#hc-receipt"), html);
  }

  function emptyReport(error) {
    return { error: error, dims: [], fixes: [], stockValue: 0, exposure: 0, rows: 0, missingCost: 0 };
  }

  function analyzeData(text) {
    var parsed = IX.parseCsv(text);
    var headers = parsed.headers;
    var skuCol = IX.pickColumn(headers, ["sku", "item", "item code", "variant sku"]);
    var onHandCol = IX.pickColumn(headers, ["on_hand", "on hand", "stock", "quantity"]);
    var availableCol = IX.pickColumn(headers, ["available", "available_quantity", "available quantity"]);
    var onOrderCol = IX.pickColumn(headers, ["on_order", "on order", "incoming"]);
    var costCol = IX.pickColumn(headers, ["unit_cost", "unit cost", "cost", "cost per item"]);
    var priceCol = IX.pickColumn(headers, ["price", "unit_price", "unit price"]);
    var soldCol = IX.pickColumn(headers, ["units_sold_90d", "units sold 90d", "units_sold", "units sold"]);
    var daysCol = IX.pickColumn(headers, ["days_since_last_sale", "days since last sale"]);

    if (skuCol === -1 || onHandCol === -1 || soldCol === -1 || priceCol === -1) {
      return emptyReport("The file needs sku, on_hand, units_sold_90d and price columns.");
    }

    var lt = IX.parseNumber(IX.value("hcLead"));
    var ss = IX.parseNumber(IX.value("hcSafety"));
    var tc = IX.parseNumber(IX.value("hcTarget"));
    lt = lt === null ? 30 : lt;
    ss = ss === null ? 14 : ss;
    tc = tc === null ? 60 : tc;

    var rows = [];
    parsed.rows.forEach(function (cells) {
      var sku = IX.readCell(cells, skuCol);
      var onHand = IX.parseNumber(IX.readCell(cells, onHandCol));
      var units = IX.parseNumber(IX.readCell(cells, soldCol));
      if (!sku || onHand === null || units === null) return;

      var available = IX.parseNumber(IX.readCell(cells, availableCol));
      available = available === null ? onHand : available;
      var onOrder = IX.parseNumber(IX.readCell(cells, onOrderCol));
      onOrder = onOrder === null ? 0 : onOrder;
      var cost = IX.parseNumber(IX.readCell(cells, costCol));
      var price = IX.parseNumber(IX.readCell(cells, priceCol));
      var daysSince = IX.parseNumber(IX.readCell(cells, daysCol));
      var velocity = units / 90;
      var cover = velocity > 0 ? onHand / velocity : null;
      var capital = cost === null ? null : Math.max(0, onHand) * cost;
      var excess = velocity > 0 ? Math.max(0, onHand - tc * velocity) : null;
      var exposureUnits = velocity > 0 ? Math.max(0, velocity * (lt + ss) - available - onOrder) : 0;
      rows.push({
        sku: sku,
        onHand: onHand,
        available: available,
        onOrder: onOrder,
        cost: cost,
        price: price,
        velocity: velocity,
        trailingRevenue: units * (price === null ? 0 : price),
        cover: cover,
        capital: capital,
        excess: excess,
        exposure: exposureUnits * (price === null ? 0 : price),
        daysSince: daysSince,
      });
    });

    if (rows.length === 0) return emptyReport("No valid data rows found.");

    var trailingRevenue = rows.reduce(function (sum, row) { return sum + row.trailingRevenue; }, 0);
    var stockValue = rows.reduce(function (sum, row) { return sum + (row.capital || 0); }, 0);
    var exposure = rows.reduce(function (sum, row) { return sum + row.exposure; }, 0);
    var agedExcess = rows.reduce(function (sum, row) {
      if (row.onHand <= 0) return sum;
      if (row.daysSince !== null && row.daysSince >= 180) return sum + (row.capital || 0);
      if (row.velocity === 0) return sum;
      if (row.cover !== null && row.cover > tc) return sum + (row.excess || 0) * (row.cost || 0);
      return sum;
    }, 0);
    var missingCost = rows.filter(function (row) { return row.cost === null; }).length / rows.length;
    var sortedValues = rows.map(function (row) { return row.capital || 0; }).sort(function (a, b) { return b - a; });
    var topCount = Math.max(1, Math.ceil(sortedValues.length * 0.2));
    var topShare = stockValue > 0
      ? sortedValues.slice(0, topCount).reduce(function (a, b) { return a + b; }, 0) / stockValue
      : 0;

    var dims = [
      {
        key: "stockout",
        label: "Stockout risk",
        weight: 30,
        score: dimensionScore(trailingRevenue > 0 ? exposure / trailingRevenue : 0, 0.05, 0.6),
      },
      {
        key: "aged",
        label: "Aged / excess cash",
        weight: 25,
        score: dimensionScore(stockValue > 0 ? agedExcess / stockValue : 0, 0.1, 0.6),
      },
      {
        key: "coverage",
        label: "Reorder coverage",
        weight: 20,
        score: dimensionScore(
          trailingRevenue > 0
            ? rows.filter(function (row) { return row.exposure > 0 && row.onOrder === 0; })
                .reduce(function (sum, row) { return sum + row.trailingRevenue; }, 0) / trailingRevenue
            : 0,
          0,
          0.8
        ),
      },
      {
        key: "data",
        label: "Data quality",
        weight: 15,
        score: dimensionScore(missingCost, 0.02, 0.3),
      },
      {
        key: "concentration",
        label: "Concentration",
        weight: 10,
        score: dimensionScore(topShare, 0.3, 0.8),
      },
    ];
    // Omit any dimension whose denominator is missing; the remaining weights renormalise.
    var computedDims = dims.filter(function (dim) {
      if (dim.key === "coverage" && onOrderCol === -1) return false;
      if ((dim.key === "stockout" || dim.key === "coverage") && trailingRevenue <= 0) return false;
      if ((dim.key === "aged" || dim.key === "concentration") && stockValue <= 0) return false;
      return true;
    });

    var fixes = rows
      .filter(function (row) { return row.exposure > 0 || (row.excess || 0) > 0 || row.cost === null; })
      .map(function (row) {
        if (row.cost === null) {
          return {
            kind: "Fix the data",
            sku: row.sku,
            value: 0,
            text: row.sku + " has no cost — that stock is invisible to every dollar metric.",
          };
        }
        if (row.exposure > 0) {
          return {
            kind: "Protect revenue",
            sku: row.sku,
            value: row.exposure,
            text: row.sku + ": " + IX.formatMoney(row.exposure) + " of revenue exposed over lead plus safety days.",
          };
        }
        return {
          kind: "Release cash",
          sku: row.sku,
          value: (row.excess || 0) * (row.cost || 0),
          text: row.sku + ": " + IX.formatNumber(row.excess || 0, 0) + " units above target cover.",
        };
      })
      .sort(function (a, b) { return b.value - a.value; })
      .slice(0, 6);

    return {
      error: "",
      dims: computedDims,
      fixes: fixes,
      stockValue: stockValue,
      exposure: exposure,
      rows: rows.length,
      missingCost: missingCost,
    };
  }

  function renderData() {
    if (!state.csvText) {
      IX.render(IX.$("#hc-error"), "");
      IX.render(IX.$("#hc-results"), "");
      return;
    }
    var report = analyzeData(state.csvText);
    IX.render(IX.$("#hc-error"), report.error ? '<p class="banner">' + esc(report.error) + "</p>" : "");
    if (report.error) {
      IX.render(IX.$("#hc-results"), "");
      return;
    }

    var score = weightedScore(report.dims);
    var band = bandFor(score);
    var bars = report.dims.map(function (dim) {
      return IX.bar(dim.label, dim.score, IX.formatNumber(dim.score, 0), dim.score < 50);
    }).join("");

    var fixesHtml = report.fixes.length === 0
      ? IX.emptyState("No exposures or excess found in this file.")
      : '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
        '<th scope="col">Family</th><th scope="col">SKU</th><th scope="col" class="num">Value</th><th scope="col">What to do</th>' +
        "</tr></thead><tbody>" +
        report.fixes.map(function (fix) {
          return (
            "<tr><td>" + IX.badge(fix.kind) + "</td>" +
            "<td>" + esc(fix.sku) + "</td>" +
            '<td class="num">' + IX.formatMoney(fix.value) + "</td>" +
            '<td class="wrap">' + esc(fix.text) + "</td></tr>"
          );
        }).join("") +
        "</tbody></table></div>";

    var html =
      '<section class="panel" aria-label="Health results">' +
      '<div class="panelHead"><h2 class="panelTitle">Health score</h2>' +
      '<p class="panelMeta">' + report.rows + " SKUs · computed from your file</p></div>" +
      '<div class="statGrid">' +
      IX.stat("Score", IX.formatNumber(score, 0) + " / 100 · " + band) +
      IX.stat("Revenue exposure", IX.formatMoney(report.exposure), report.exposure > 0) +
      IX.stat("Stock value at cost", IX.formatMoney(report.stockValue)) +
      IX.stat("Missing cost", IX.formatPct(report.missingCost)) +
      "</div>" +
      '<div style="margin-top:1.25rem">' + bars + "</div>" +
      '<details class="explain"><summary>How this score is calculated</summary>' +
      '<p class="explainBody">Each dimension is normalised against a healthy and a failing anchor: stockout risk (5% to 60% of trailing revenue, weight 30), aged/excess cash (10% to 60% of stock value, weight 25), reorder coverage (0% to 80% of trailing revenue held by at-risk SKUs with nothing on order, weight 20), data quality (2% to 30% missing cost, weight 15) and concentration (30% to 80% top-20% share, weight 10). Weights renormalise over the dimensions computed. Bands: 85–100 Strong, 70–84 Fair, 50–69 Watch, 30–49 At risk, 0–29 Critical.</p>' +
      "</details></section>" +
      '<section class="panel mt" aria-label="Fix list">' +
      '<div class="panelHead"><h2 class="panelTitle">Ranked fix list</h2>' +
      '<p class="panelMeta">Ranked by money</p></div>' +
      fixesHtml +
      '<div class="downloadRow"><button type="button" class="button" id="download-fixes-btn">Download fix list CSV</button></div>' +
      '<p class="help">This report diagnoses. It does not emit a buying list, markdown ladder or aging buckets — those are the separate tools.</p>' +
      "</section>";

    IX.render(IX.$("#hc-results"), html);
    var button = IX.$("#download-fixes-btn");
    if (button) {
      IX.onClick(button, function () {
        var headers = ["family", "sku", "value", "recommendation"];
        var body = report.fixes.map(function (fix) {
          return [fix.kind, fix.sku, fix.value.toFixed(2), fix.text];
        });
        IX.downloadCsv("health-fix-list.csv", headers, body);
      });
    }
  }

  function render() {
    if (state.mode === "quick") renderQuick();
    else renderData();
  }

  IX.$$(".tab").forEach(function (button) {
    button.addEventListener("click", function () {
      state.mode = button.getAttribute("data-mode");
      IX.$$(".tab").forEach(function (other) {
        other.setAttribute("aria-pressed", String(other === button));
      });
      IX.$("#mode-quick").hidden = state.mode !== "quick";
      IX.$("#mode-data").hidden = state.mode !== "data";
      render();
    });
  });

  IX.$$("[data-quick]").forEach(function (select) {
    select.addEventListener("change", renderQuick);
  });
  ["hcLead", "hcSafety", "hcTarget"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderData);
  });

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("health-sample.csv", HEADERS, SAMPLE);
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("health-template.csv", HEADERS, []);
  });
  IX.onCsvFile("hc-file", "hc-hint", function (text) {
    state.csvText = text;
    renderData();
  });

  render();
})();
