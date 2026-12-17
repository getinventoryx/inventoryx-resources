/*
 * Clearance Markdown Planner
 * A dated markdown ladder with a fee-adjusted cost floor and carrying cost.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var today = new Date();

  function num(id) {
    return IX.parseNumber(IX.value(id));
  }

  function readInputs() {
    var stepCount = Math.min(Math.max(num("cl-steps") === null ? 3 : num("cl-steps"), 1), 4);
    var discounts = [];
    var sellthrough = [];
    for (var index = 0; index < stepCount; index += 1) {
      var discount = num("cl-discount-" + index);
      var sell = num("cl-sell-" + index);
      discounts.push((discount === null ? 0 : discount) / 100);
      sellthrough.push((sell === null ? 0 : sell) / 100);
    }
    return {
      sku: IX.value("cl-sku"),
      units: num("cl-units") === null ? 0 : num("cl-units"),
      cost: num("cl-cost"),
      price: num("cl-price"),
      originalPrice: num("cl-original"),
      clearBy: IX.value("cl-clear"),
      stepCount: stepCount,
      mode: IX.value("cl-mode"),
      discounts: discounts,
      sellthrough: sellthrough,
      feePct: Math.min(Math.max((num("cl-feePct") === null ? 0 : num("cl-feePct")) / 100, 0), 0.5),
      feeFixed: num("cl-feeFixed") === null ? 0 : num("cl-feeFixed"),
      carryRate: (num("cl-carry") === null ? 25 : num("cl-carry")) / 100,
      residual: (num("cl-residual") === null ? 0 : num("cl-residual")) / 100,
    };
  }

  function compute() {
    var form = readInputs();
    var cost = form.cost;
    var price = form.price;
    var original = form.originalPrice === null ? price : form.originalPrice;
    var clearDate = IX.parseDate(form.clearBy);
    var horizon = clearDate ? IX.daysBetween(today, clearDate) : null;
    var discountsValid = form.discounts.every(function (value) { return value >= 0 && value <= 0.99; }) &&
      form.discounts.every(function (value, index) { return index === 0 || value > form.discounts[index - 1]; });

    var floor = cost === null ? null : (cost + form.feeFixed) / (1 - form.feePct);
    var breakEven = cost !== null && price ? 1 - cost / price : null;
    var breakEvenFee = floor !== null && price ? 1 - floor / price : null;
    var stepDays = horizon && horizon > 0 ? horizon / form.stepCount : 0;

    var ladder = [];
    var remaining = form.units;
    var elapsedDays = 0;
    var linearRate = horizon && horizon > 0 ? form.units / horizon : 0;

    for (var index = 0; index < form.stepCount; index += 1) {
      var discount = form.discounts[index] || 0;
      var rawPrice = price === null ? 0 : price * (1 - discount);
      var stepPrice = floor !== null && rawPrice < floor ? floor : rawPrice;
      var clipped = floor !== null && rawPrice < floor;
      var startUnits = remaining;
      var sold = form.mode === "linear"
        ? Math.min(startUnits, IX.roundHalfUp(linearRate * stepDays))
        : Math.min(startUnits, IX.roundHalfUp(startUnits * Math.min(Math.max(form.sellthrough[index] || 0, 0), 1)));
      remaining = Math.max(0, remaining - sold);
      var stepStart = IX.addDays(today, Math.round(elapsedDays));
      elapsedDays += stepDays;
      var stepEnd = IX.addDays(today, Math.round(elapsedDays));
      ladder.push({
        step: index + 1,
        days: Math.round(stepDays),
        startDate: IX.isoDate(stepStart),
        endDate: IX.isoDate(stepEnd),
        discount: discount,
        price: stepPrice,
        startUnits: startUnits,
        sellthrough: form.mode === "linear" ? (startUnits > 0 ? sold / startUnits : 0) : form.sellthrough[index] || 0,
        sold: sold,
        revenue: sold * stepPrice,
        margin: cost === null ? 0 : sold * (stepPrice - cost),
        netProceeds: sold * (stepPrice * (1 - form.feePct) - form.feeFixed) - (cost === null ? 0 : sold * cost),
        carry: cost === null ? 0 : cost * ((startUnits + remaining) / 2) * form.carryRate * (stepDays / 365),
        clipped: clipped,
      });
    }

    var unitsSold = ladder.reduce(function (sum, step) { return sum + step.sold; }, 0);
    var cashRecovered = ladder.reduce(function (sum, step) { return sum + step.revenue; }, 0);
    var grossMargin = ladder.reduce(function (sum, step) { return sum + step.margin; }, 0);
    var totalCarry = ladder.reduce(function (sum, step) { return sum + step.carry; }, 0);
    var residualUnits = remaining;
    var residualCapital = cost === null ? null : residualUnits * cost;
    var residualValue = residualCapital === null ? null : residualCapital * form.residual;
    var netContribution = ladder.reduce(function (sum, step) { return sum + step.netProceeds; }, 0);
    var netPlanValue = cost === null || residualValue === null ? null : netContribution - totalCarry + residualValue;
    var marginGiveUp = price === null ? null : ladder.reduce(function (sum, step) { return sum + step.sold * (price - step.price); }, 0);
    var holdCostMonth = cost === null ? null : cost * form.units * form.carryRate / 12;
    var breakEvenMonths = marginGiveUp === null || holdCostMonth === null || holdCostMonth === 0 ? null : marginGiveUp / holdCostMonth;

    var blocked = price === null || cost === null || price <= cost || !horizon || horizon < 14 || !discountsValid;
    var blockReason = price === null || cost === null
      ? "Cost and price are required: the floor is the whole product."
      : price <= cost
        ? "This SKU is already at or below cost. A markdown ladder cannot fix it; that is a liquidation decision."
        : !horizon
          ? "Enter a valid clear-by date."
          : horizon < 14
            ? "The clear-by date must be at least 14 days out."
            : !discountsValid
              ? "Step discounts must increase (for example 20 / 35 / 50) and stay between 0 and 99%."
              : "";

    return {
      form: form,
      original: original,
      horizon: horizon,
      floor: floor,
      breakEven: breakEven,
      breakEvenFee: breakEvenFee,
      ladder: ladder,
      unitsSold: unitsSold,
      cashRecovered: cashRecovered,
      grossMargin: grossMargin,
      totalCarry: totalCarry,
      residualUnits: residualUnits,
      residualCapital: residualCapital,
      netPlanValue: netPlanValue,
      marginGiveUp: marginGiveUp,
      breakEvenMonths: breakEvenMonths,
      blocked: blocked,
      blockReason: blockReason,
    };
  }

  function render() {
    var plan = compute();
    var form = plan.form;

    for (var index = 0; index < 4; index += 1) {
      var row = IX.$('[data-step="' + index + '"]');
      if (row) row.hidden = index >= form.stepCount;
      var sell = document.getElementById("cl-sell-" + index);
      if (sell) sell.disabled = form.mode === "linear";
    }

    var meta = (form.sku || "SKU") + " · " + form.stepCount + " steps · " +
      (plan.horizon === null ? "—" : plan.horizon + " days");

    var receipt =
      '<header class="receiptHead">' +
      '<p class="brand--receipt">Clearance Plan</p>' +
      '<p class="meta">' + esc(meta) + "</p>" +
      "</header>" +
      '<div class="divider"></div>';

    if (plan.blocked) {
      receipt += '<p class="banner">' + esc(plan.blockReason) + "</p>";
    } else {
      receipt += IX.totals("Units sold / start", plan.unitsSold + " / " + form.units) +
        IX.totals("Cash recovered (est.)", IX.formatMoney(plan.cashRecovered), "good") +
        IX.totals("Gross margin (est.)", IX.formatMoney(plan.grossMargin)) +
        IX.totals("Carrying cost of plan", IX.formatMoney(plan.totalCarry)) +
        IX.totals("Residual units", String(plan.residualUnits)) +
        IX.totals("Residual capital", IX.formatMoney(plan.residualCapital)) +
        IX.totals("Net plan value (est.)", IX.formatMoney(plan.netPlanValue), plan.netPlanValue !== null && plan.netPlanValue < 0 ? "danger" : "") +
        '<div class="divider"></div>' +
        IX.totals("Break-even discount", plan.breakEven === null ? "—" : IX.formatPct(plan.breakEven)) +
        IX.totals(
          "Fee-adjusted floor",
          IX.formatMoney(plan.floor) + " (" + (plan.breakEvenFee === null ? "—" : IX.formatPct(plan.breakEvenFee) + " off") + ")"
        ) +
        IX.totals(
          "Current price vs original",
          plan.original && form.price && plan.original > 0 ? IX.formatPct(1 - form.price / plan.original, 0) : "—"
        ) +
        IX.totals("Margin given up", IX.formatMoney(plan.marginGiveUp)) +
        IX.totals(
          "Break-even hold",
          plan.breakEvenMonths === null ? "—" : IX.formatNumber(plan.breakEvenMonths, 1) + " months"
        ) +
        '<div class="divider"></div>' +
        '<p class="meta">This is a schedule of prices and assumptions, not a forecast. No price goes below the floor without being clipped and flagged.</p>';
    }
    receipt += '<div class="barcode" aria-hidden="true"></div>';
    IX.render(IX.$("#cl-receipt"), receipt);

    if (plan.blocked) {
      IX.render(IX.$("#cl-ladder"), "");
      return;
    }

    var body = plan.ladder.map(function (step) {
      return (
        "<tr><td>" + step.step + "</td>" +
        "<td>" + esc(step.startDate) + "</td>" +
        "<td>" + esc(step.endDate) + "</td>" +
        '<td class="num">' + step.days + "</td>" +
        '<td class="num">' + IX.formatPct(step.discount, 0) + "</td>" +
        '<td class="num">' + IX.formatMoney(step.price) + "</td>" +
        '<td class="num">' + step.startUnits + "</td>" +
        '<td class="num">' + IX.formatPct(step.sellthrough, 0) + "</td>" +
        '<td class="num">' + step.sold + "</td>" +
        '<td class="num">' + IX.formatMoney(step.revenue) + "</td>" +
        '<td class="num">' + IX.formatMoney(step.margin) + "</td>" +
        "<td>" + (step.clipped ? IX.badge("Clipped to floor", "warn") : "—") + "</td></tr>"
      );
    }).join("");

    var ladderHtml =
      '<section class="panel mt" aria-label="Ladder">' +
      '<div class="panelHead"><h2 class="panelTitle">Dated ladder</h2>' +
      '<p class="panelMeta">' +
      (form.mode === "linear" ? "Linear assumption — discounts change price only" : "Sell-through entered per step") +
      "</p></div>" +
      '<div class="tableWrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="table"><thead><tr>' +
      "<th scope=\"col\">Step</th><th scope=\"col\">Start</th><th scope=\"col\">End</th><th scope=\"col\" class=\"num\">Days</th><th scope=\"col\" class=\"num\">Discount</th><th scope=\"col\" class=\"num\">Price</th>" +
      "<th scope=\"col\" class=\"num\">Start units</th><th scope=\"col\" class=\"num\">Sell-through</th><th scope=\"col\" class=\"num\">Sold</th><th scope=\"col\" class=\"num\">Revenue</th><th scope=\"col\" class=\"num\">Margin</th><th scope=\"col\">Flag</th>" +
      "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<div class="downloadRow"><button type="button" class="button" id="download-plan-btn">Download plan CSV</button></div>' +
      '<p class="help">Discounts are off the current price, cumulatively, never off the previous step. The ladder recomputes from the units remaining at each step.</p>' +
      "</section>";

    IX.render(IX.$("#cl-ladder"), ladderHtml);
    var button = IX.$("#download-plan-btn");
    if (button) {
      IX.onClick(button, function () {
        var headers = [
          "step", "start_date", "end_date", "days", "discount_pct", "price",
          "start_units", "sellthrough_pct", "sold", "revenue", "margin",
        ];
        var rows = plan.ladder.map(function (step) {
          return [
            step.step,
            step.startDate,
            step.endDate,
            step.days,
            (step.discount * 100).toFixed(1),
            step.price.toFixed(2),
            step.startUnits,
            (step.sellthrough * 100).toFixed(1),
            step.sold,
            step.revenue.toFixed(2),
            step.margin.toFixed(2),
          ];
        });
        IX.downloadCsv("clearance-plan.csv", headers, rows);
      });
    }
  }

  // Default clear-by date: 60 days from today, matching the on-site planner.
  var clearInput = IX.$("#cl-clear");
  if (clearInput && !clearInput.value) {
    clearInput.value = IX.isoDate(IX.addDays(today, 60));
  }

  ["cl-sku", "cl-units", "cl-cost", "cl-price", "cl-original", "cl-clear", "cl-residual",
    "cl-feePct", "cl-feeFixed", "cl-carry",
    "cl-discount-0", "cl-discount-1", "cl-discount-2", "cl-discount-3",
    "cl-sell-0", "cl-sell-1", "cl-sell-2", "cl-sell-3"].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) node.addEventListener("input", render);
  });
  var stepsSelect = IX.$("#cl-steps");
  if (stepsSelect) stepsSelect.addEventListener("change", render);
  var modeSelect = IX.$("#cl-mode");
  if (modeSelect) modeSelect.addEventListener("change", render);

  render();
})();
