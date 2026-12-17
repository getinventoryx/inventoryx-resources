/*
 * Size-Run Purchase Order Planner
 * Stockout-adjusted size curve split across a buy budget, rounded to pack and MOQ.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var HEADERS = ["size", "units_sold", "size_oos_days"];

  var INITIAL_SIZES = [
    { size: "XS", sold: "48", oos: "0" },
    { size: "S", sold: "180", oos: "0" },
    { size: "M", sold: "420", oos: "18" },
    { size: "L", sold: "330", oos: "6" },
    { size: "XL", sold: "160", oos: "0" },
    { size: "XXL", sold: "62", oos: "0" },
  ];

  var state = { rows: INITIAL_SIZES.map(function (row) { return { size: row.size, sold: row.sold, oos: row.oos }; }) };

  function num(id) {
    return IX.parseNumber(IX.value(id));
  }

  function packFloorFor(moq, pack) {
    return pack > 1 ? Math.ceil(moq / pack) * pack : moq;
  }

  function compute() {
    var period = num("sr-period");
    period = period === null ? 90 : period;
    var budget = num("sr-budget");
    budget = budget === null ? 1200 : budget;
    var cost = num("sr-cost");
    var price = num("sr-price");
    var moq = num("sr-moq");
    moq = moq === null ? 0 : moq;
    var pack = num("sr-pack");
    pack = Math.max(1, pack === null ? 1 : pack);
    var policy = IX.value("sr-policy");

    var parsedRows = state.rows.map(function (row) {
      var soldValue = Math.max(IX.parseNumber(row.sold) || 0, 0);
      var oosValue = Math.min(Math.max(IX.parseNumber(row.oos) || 0, 0), period);
      var inStock = Math.max(period - oosValue, 0);
      return {
        size: row.size,
        sold: row.sold,
        oos: row.oos,
        soldValue: soldValue,
        oosValue: oosValue,
        inStock: inStock,
        rate: inStock > 0 ? soldValue / inStock : 0,
      };
    });

    var totalSold = parsedRows.reduce(function (sum, row) { return sum + row.soldValue; }, 0);
    var totalRate = parsedRows.reduce(function (sum, row) { return sum + (row.soldValue > 0 ? row.rate : 0); }, 0);

    var planned = parsedRows.map(function (row) {
      var naiveShare = totalSold > 0 ? row.soldValue / totalSold : 0;
      var rawShare = row.soldValue > 0 && totalRate > 0 ? row.rate / totalRate : 0;
      var capped = rawShare > naiveShare * 2 ? naiveShare * 2 : rawShare;
      return Object.assign({}, row, { naiveShare: naiveShare, rawShare: rawShare, capped: capped });
    });
    var cappedTotal = planned.reduce(function (sum, row) { return sum + row.capped; }, 0);

    var adjusted = planned.map(function (row) {
      var share = cappedTotal > 0 ? row.capped / cappedTotal : 0;
      var target = budget * share;
      var packFloor = packFloorFor(moq, pack);
      var rounded = row.soldValue === 0
        ? 0
        : pack > 1
          ? Math.max(packFloor, (policy === "always_up" ? Math.ceil(target / pack) : Math.round(target / pack)) * pack)
          : Math.max(moq, policy === "always_up" ? Math.ceil(target) : Math.round(target));
      var naiveTarget = budget * row.naiveShare;
      return Object.assign({}, row, {
        share: share,
        target: target,
        rounded: rounded,
        overage: rounded - target,
        curveShift: target - naiveTarget,
      });
    });

    var totalRounded = adjusted.reduce(function (sum, row) { return sum + row.rounded; }, 0);
    var overageUnits = adjusted.reduce(function (sum, row) { return sum + Math.max(0, row.overage); }, 0);
    var overageCost = cost === null ? null : overageUnits * cost;
    var revenueAtRisk = price === null
      ? null
      : adjusted.reduce(function (sum, row) { return sum + (row.curveShift < 0 ? -row.curveShift : 0); }, 0) * price;
    var cappedSizes = adjusted.filter(function (row) { return row.rawShare > row.naiveShare * 2 && row.soldValue > 0; });

    var anchorSize = null;
    adjusted.forEach(function (row) {
      if (anchorSize === null || row.curveShift > anchorSize.curveShift) anchorSize = row;
    });

    var carried = adjusted.filter(function (row) { return row.rounded > 0; });
    var minIndex = carried.length ? adjusted.indexOf(carried[0]) : -1;
    var maxIndex = carried.length ? adjusted.indexOf(carried[carried.length - 1]) : -1;
    var broken = adjusted.map(function (row, index) {
      return index > minIndex && index < maxIndex && row.rounded === 0;
    });

    return {
      period: period,
      budget: budget,
      cost: cost,
      price: price,
      moq: moq,
      pack: pack,
      adjusted: adjusted,
      totalRounded: totalRounded,
      overageUnits: overageUnits,
      overageCost: overageCost,
      revenueAtRisk: revenueAtRisk,
      cappedSizes: cappedSizes,
      anchorSize: anchorSize,
      broken: broken,
    };
  }

  function buildTable() {
    var body = IX.$("#sr-tbody");
    body.innerHTML = state.rows.map(function (row, index) {
      return (
        "<tr>" +
        '<td><input class="input" style="max-width:5rem" data-row="' + index + '" data-field="size" value="' + esc(row.size) + '" aria-label="Size ' + (index + 1) + '"></td>' +
        '<td class="num"><input class="input" style="max-width:6rem;text-align:right" type="number" min="0" data-row="' + index + '" data-field="sold" value="' + esc(row.sold) + '" aria-label="Units sold ' + esc(row.size) + '"></td>' +
        '<td class="num"><input class="input" style="max-width:6rem;text-align:right" type="number" min="0" data-row="' + index + '" data-field="oos" value="' + esc(row.oos) + '" aria-label="Days out of stock ' + esc(row.size) + '"></td>' +
        '<td class="num" data-cell="naiveShare"></td>' +
        '<td class="num" data-cell="share"></td>' +
        '<td class="num" data-cell="target"></td>' +
        '<td class="num" data-cell="rounded"></td>' +
        '<td class="num" data-cell="overage"></td>' +
        '<td data-cell="flag"></td></tr>'
      );
    }).join("");
  }

  function updateTable(plan) {
    var rows = IX.$$("#sr-tbody tr");
    plan.adjusted.forEach(function (row, index) {
      var tr = rows[index];
      if (!tr) return;
      tr.querySelector('[data-cell="naiveShare"]').textContent = IX.formatPct(row.naiveShare, 2);
      tr.querySelector('[data-cell="share"]').textContent = IX.formatPct(row.share, 2);
      tr.querySelector('[data-cell="target"]').textContent = IX.formatNumber(row.target, 1);
      var roundedCell = tr.querySelector('[data-cell="rounded"]');
      roundedCell.textContent = String(row.rounded);
      roundedCell.classList.toggle("dangerText", Boolean(plan.broken[index]));
      tr.querySelector('[data-cell="overage"]').textContent = IX.formatNumber(row.overage, 1);

      // Keep labels in step when the size name is edited.
      var soldInput = tr.querySelector('[data-field="sold"]');
      var oosInput = tr.querySelector('[data-field="oos"]');
      if (soldInput) soldInput.setAttribute("aria-label", "Units sold " + row.size);
      if (oosInput) oosInput.setAttribute("aria-label", "Days out of stock " + row.size);

      var flag;
      if (plan.broken[index]) {
        flag = IX.badge("Broken run", "bad");
      } else if (row.rounded > 0 && row.rounded === packFloorFor(plan.moq, plan.pack) && row.target < row.rounded) {
        flag = IX.badge("MOQ floor", "warn");
      } else if (row.rawShare > row.naiveShare * 2 && row.soldValue > 0) {
        flag = IX.badge("Capped", "warn");
      } else {
        flag = "—";
      }
      IX.render(tr.querySelector('[data-cell="flag"]'), flag);
    });
  }

  function render() {
    var plan = compute();

    var budgetValue = IX.formatNumber(plan.budget, 0) +
      " (" + (plan.totalRounded > plan.budget ? "+" + (plan.totalRounded - plan.budget) : "within") + ")";
    var anchor = plan.anchorSize && plan.anchorSize.curveShift > 0
      ? plan.anchorSize.size + " +" + IX.formatNumber(plan.anchorSize.curveShift, 0)
      : "none";
    var style = IX.value("sr-style") || "Style";

    var receipt =
      '<header class="receiptHead">' +
      '<p class="brand--receipt">Size Run</p>' +
      '<p class="meta">' + esc(style) + " · " + plan.period + "-day window</p>" +
      "</header>" +
      '<div class="divider"></div>' +
      IX.totals("Units to order", IX.formatNumber(plan.totalRounded, 0)) +
      IX.totals("Budget", budgetValue, plan.totalRounded > plan.budget ? "danger" : "good") +
      IX.totals("Overage units", IX.formatNumber(plan.overageUnits, 1)) +
      IX.totals("Overage cost (est.)", IX.formatMoney(plan.overageCost)) +
      '<div class="divider"></div>' +
      IX.totals("Units shifted to the top size", anchor) +
      IX.totals("Revenue at risk (est.)", IX.formatMoney(plan.revenueAtRisk)) +
      IX.totals("Capped sizes", plan.cappedSizes.length === 0 ? "none" : plan.cappedSizes.map(function (row) { return row.size; }).join(", ")) +
      '<div class="divider"></div>' +
      '<p class="meta">This plans the mix, not the total. The budget is an input, and the curve is yours, corrected for the days each size was available.</p>' +
      '<div class="barcode" aria-hidden="true"></div>';

    IX.render(IX.$("#sr-receipt"), receipt);
    updateTable(plan);
  }

  /* Table editing: one delegated listener, computed cells update in place. */
  IX.$("#sr-tbody").addEventListener("input", function (event) {
    var target = event.target;
    if (!target || !target.getAttribute) return;
    var rowIndex = target.getAttribute("data-row");
    var field = target.getAttribute("data-field");
    if (rowIndex === null || !field || !state.rows[Number(rowIndex)]) return;
    state.rows[Number(rowIndex)][field] = target.value;
    render();
  });

  ["sr-style", "sr-period", "sr-budget", "sr-cost", "sr-price", "sr-moq", "sr-pack"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", render);
  });
  IX.$("#sr-policy").addEventListener("change", render);

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("size-run-sample.csv", HEADERS, INITIAL_SIZES.map(function (row) {
      return [row.size, row.sold, row.oos];
    }));
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("size-run-template.csv", HEADERS, []);
  });

  var uploadError = "";
  IX.onCsvFile("sr-file", "sr-hint", function (text) {
    var parsed = IX.parseCsv(text);
    var headers = parsed.headers;
    var sizeCol = IX.pickColumn(headers, ["size", "option", "variant"]);
    var soldCol = IX.pickColumn(headers, ["units_sold", "units sold", "sold", "quantity"]);
    var oosCol = IX.pickColumn(headers, ["size_oos_days", "oos_days", "out_of_stock_days", "oos"]);

    if (sizeCol === -1 || soldCol === -1) {
      uploadError = "The file needs size and units_sold columns. The table was not changed.";
      IX.render(IX.$("#sr-error"), '<p class="banner">' + esc(uploadError) + "</p>");
      return;
    }

    var next = [];
    parsed.rows.forEach(function (cells) {
      var size = IX.readCell(cells, sizeCol);
      if (!size) return;
      next.push({
        size: size,
        sold: IX.readCell(cells, soldCol) || "0",
        oos: IX.readCell(cells, oosCol) || "0",
      });
    });

    if (next.length === 0) {
      uploadError = "No size rows were found. The table was not changed.";
      IX.render(IX.$("#sr-error"), '<p class="banner">' + esc(uploadError) + "</p>");
      return;
    }

    uploadError = "";
    IX.render(IX.$("#sr-error"), "");
    state.rows = next;
    buildTable();
    render();
  });

  IX.$("#download-btn").addEventListener("click", function () {
    var plan = compute();
    var headers = [
      "size", "units_sold", "size_oos_days", "naive_share_pct",
      "adjusted_share_pct", "target_units", "order_units", "overage_units",
    ];
    var rows = plan.adjusted.map(function (row) {
      return [
        row.size,
        row.soldValue,
        row.oosValue,
        (row.naiveShare * 100).toFixed(2),
        (row.share * 100).toFixed(2),
        row.target.toFixed(2),
        row.rounded,
        row.overage.toFixed(2),
      ];
    });
    IX.downloadCsv("size-run-order.csv", headers, rows);
  });

  buildTable();
  render();
})();
