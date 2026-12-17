/*
 * Inventory Aging Report
 * Buckets stock and value by age from a CSV file, entirely in the browser.
 */
(function () {
  "use strict";

  var IX = window.IX;
  var esc = IX.escapeHtml;

  var HEADERS = ["sku", "quantity", "unit_cost", "age_days", "age_bucket"];

  var SAMPLE = [
    ["TEE-BLK-M", 120, 8, 1, ""],
    ["TEE-BLK-L", 40, 8, 0, ""],
    ["HOOD-GRY-M", 43, 22, 12, ""],
    ["SOCKS-3PK", 28, 5, 24, ""],
    ["CAP-NVY", 60, "", 3, ""],
    ["MUG-CER-11", 120, 4.5, 61, ""],
    ["BAG-TOT-NAT", 120, 6, 143, ""],
    ["CANDLE-01", 40, 7.5, 212, ""],
    ["LAMP-DSK", -2, 31, 9, ""],
  ];

  var BUCKET_DAYS = {
    "0_30": 30,
    "30_60": 60,
    "60_90": 90,
    "90_180": 180,
    "180_plus": 181,
    never_sold: 180,
  };

  var BUCKETS = [
    { label: "0–30 days", min: 0, max: 30 },
    { label: "31–60 days", min: 31, max: 60 },
    { label: "61–90 days", min: 61, max: 90 },
    { label: "91–180 days", min: 91, max: 180 },
    { label: "181+ days", min: 181, max: Infinity },
  ];

  var state = { csvText: "" };

  function analyze(text, carryRate) {
    var parsed = IX.parseCsv(text);
    var headers = parsed.headers;
    var skuCol = IX.pickColumn(headers, ["sku", "item", "item code", "variant sku"]);
    var qtyCol = IX.pickColumn(headers, ["quantity", "qty", "on_hand", "on hand", "stock"]);
    var costCol = IX.pickColumn(headers, ["unit_cost", "unit cost", "cost", "cost per item"]);
    var ageCol = IX.pickColumn(headers, ["age_days", "age days", "days", "days_since_last_sale", "days since last sale"]);
    var bucketCol = IX.pickColumn(headers, ["age_bucket", "aging_bucket", "bucket"]);

    if (skuCol === -1 || qtyCol === -1) {
      return { error: "The file needs a sku column and a quantity column.", rows: [] };
    }

    var rows = [];
    parsed.rows.forEach(function (cells) {
      var sku = IX.readCell(cells, skuCol);
      var qty = IX.parseNumber(IX.readCell(cells, qtyCol));
      if (!sku || qty === null) return;

      var rawAge = IX.readCell(cells, ageCol);
      var bucketLabel = IX.readCell(cells, bucketCol).toLowerCase();
      var age = rawAge ? IX.parseNumber(rawAge) : bucketLabel in BUCKET_DAYS ? BUCKET_DAYS[bucketLabel] : null;
      if (age === null || qty === 0) return;

      if (qty < 0) {
        rows.push({ sku: sku, quantity: qty, cost: null, age: age, value: null, bucket: -1, rejected: "oversold" });
        return;
      }
      if (age < 0) return;

      var cost = IX.parseNumber(IX.readCell(cells, costCol));
      var value = cost === null ? null : qty * cost;
      var bucket = BUCKETS.findIndex(function (b) { return age >= b.min && age <= b.max; });
      rows.push({ sku: sku, quantity: qty, cost: cost, age: age, value: value, bucket: bucket });
    });

    var ageable = rows.filter(function (row) { return row.bucket >= 0; });
    var totalValue = ageable.reduce(function (sum, row) { return sum + (row.value || 0); }, 0);
    var totalUnits = ageable.reduce(function (sum, row) { return sum + row.quantity; }, 0);
    var atRiskValue = ageable
      .filter(function (row) { return row.age >= 91; })
      .reduce(function (sum, row) { return sum + (row.value || 0); }, 0);
    var weightedAgeValue = totalValue > 0
      ? ageable.reduce(function (sum, row) { return sum + row.age * (row.value || 0); }, 0) / totalValue
      : null;
    var weightedAgeUnits = totalUnits > 0
      ? ageable.reduce(function (sum, row) { return sum + row.age * row.quantity; }, 0) / totalUnits
      : null;
    var missingCost = ageable.filter(function (row) { return row.value === null; }).length;
    var carry = totalValue * (carryRate / 100);

    var buckets = BUCKETS.map(function (bucket, index) {
      var bucketRows = ageable.filter(function (row) { return row.bucket === index; });
      var value = bucketRows.reduce(function (sum, row) { return sum + (row.value || 0); }, 0);
      return {
        label: bucket.label,
        lines: bucketRows.length,
        units: bucketRows.reduce(function (sum, row) { return sum + row.quantity; }, 0),
        value: value,
        share: totalValue > 0 ? value / totalValue : 0,
      };
    });

    return {
      error: "",
      rows: rows,
      ageable: ageable,
      totalValue: totalValue,
      atRiskValue: atRiskValue,
      weightedAgeValue: weightedAgeValue,
      weightedAgeUnits: weightedAgeUnits,
      missingCost: missingCost,
      carry: carry,
      buckets: buckets,
    };
  }

  function receiptHead() {
    return (
      '<header class="receiptHead">' +
      '<p class="brand--receipt">Aging Report</p>' +
      '<p class="meta">Basis: age supplied in the file</p>' +
      "</header>" +
      '<div class="divider"></div>'
    );
  }

  function render() {
    var carryRate = IX.parseNumber(IX.value("aging-carry"));
    var rate = carryRate === null ? 25 : carryRate;
    var result = state.csvText ? analyze(state.csvText, rate) : null;

    IX.render(IX.$("#aging-error"), result && result.error ? '<p class="banner">' + esc(result.error) + "</p>" : "");

    var receipt = receiptHead();
    if (!result) {
      receipt += '<p class="meta">Upload a CSV to see the bucket table.</p>';
    } else if (result.error || result.ageable.length === 0) {
      receipt += '<p class="meta">The file was read, but no rows had a usable quantity and age. Check the quantity and age_days/age_bucket columns.</p>';
    } else {
      receipt += IX.totals("Total value", IX.formatMoney(result.totalValue));
      receipt += IX.totals(
        "Value 91+ days",
        IX.formatMoney(result.atRiskValue) + " (" + IX.formatPct(result.totalValue > 0 ? result.atRiskValue / result.totalValue : null) + ")",
        result.atRiskValue > 0 ? "danger" : ""
      );
      receipt += IX.totals("Weighted age by value", IX.formatNumber(result.weightedAgeValue, 1) + " days");
      receipt += IX.totals("Weighted age by units", IX.formatNumber(result.weightedAgeUnits, 1) + " days");
      receipt += IX.totals("Carrying cost / year", IX.formatMoney(result.carry));
      receipt += '<div class="divider"></div>';
      result.buckets.forEach(function (bucket, index) {
        receipt += IX.bar(
          bucket.label,
          Math.max(bucket.share * 100, bucket.value > 0 ? 3 : 0),
          IX.formatMoney(bucket.value) + " · " + bucket.lines + (bucket.lines === 1 ? " line" : " lines"),
          index === result.buckets.length - 1
        );
      });
      receipt += '<div class="divider"></div>';
      receipt += '<p class="meta">' +
        (result.missingCost > 0
          ? result.missingCost === 1
            ? "1 line has no cost; its value is excluded. "
            : result.missingCost + " lines have no cost; their values are excluded. "
          : "") +
        "Age is not remaining shelf life. The report does not recommend a write-down.</p>";
    }
    receipt += '<div class="barcode" aria-hidden="true"></div>';
    IX.render(IX.$("#aging-receipt"), receipt);

    var detail = "";
    if (result && !result.error && result.rows.length > 0) {
      var sorted = result.ageable.slice().sort(function (a, b) { return b.age - a.age; });
      var body = sorted.slice(0, 20).map(function (row) {
        return (
          "<tr><td>" + esc(row.sku) + "</td>" +
          '<td class="num">' + IX.formatNumber(row.quantity, 0) + "</td>" +
          '<td class="num">' + IX.formatMoney(row.cost) + "</td>" +
          '<td class="num">' + IX.formatMoney(row.value) + "</td>" +
          '<td class="num">' + IX.formatNumber(row.age, 0) + "</td>" +
          "<td>" + esc(BUCKETS[row.bucket] ? BUCKETS[row.bucket].label : "—") + "</td></tr>"
        );
      }).join("");

      var oversold = result.rows.filter(function (row) { return row.rejected; }).length;
      var unusable = result.rows.length - result.ageable.length;
      detail =
        '<section class="panel mt" aria-label="Oldest lines">' +
        '<div class="panelHead"><h2 class="panelTitle">Oldest lines</h2><p class="panelMeta">Top 20 by age</p></div>' +
        '<div class="tableWrap" tabindex="0" role="region" aria-label="Oldest lines table"><table class="table"><thead><tr>' +
        '<th scope="col">SKU</th><th scope="col" class="num">Units</th><th scope="col" class="num">Unit cost</th><th scope="col" class="num">Value</th><th scope="col" class="num">Age</th><th scope="col">Bucket</th>' +
        "</tr></thead><tbody>" + body + "</tbody></table></div>" +
        '<div class="downloadRow"><button type="button" class="button" id="report-btn">Download aging report CSV</button></div>' +
        '<p class="help">Oversold lines (negative quantity) are excluded from value and buckets. ' +
        oversold + " oversold line(s)." +
        (unusable > 0 ? " " + unusable + " row(s) had no usable quantity or age." : "") +
        "</p></section>";
    }
    IX.render(IX.$("#aging-detail"), detail);

    var reportBtn = IX.$("#report-btn");
    if (reportBtn) {
      IX.onClick(reportBtn, function () {
        if (!result || result.error) return;
        var headers = ["sku", "quantity", "unit_cost", "value", "age_days", "bucket"];
        var body = result.ageable
          .slice()
          .sort(function (a, b) { return b.age - a.age; })
          .map(function (row) {
            return [
              row.sku,
              row.quantity,
              row.cost === null ? "" : row.cost,
              row.value === null ? "" : row.value.toFixed(2),
              row.age,
              BUCKETS[row.bucket] ? BUCKETS[row.bucket].label : "",
            ];
          });
        IX.downloadCsv("aging-report.csv", headers, body);
      });
    }
  }

  IX.$("#sample-btn").addEventListener("click", function () {
    IX.downloadCsv("aging-sample.csv", HEADERS, SAMPLE);
  });
  IX.$("#blank-btn").addEventListener("click", function () {
    IX.downloadCsv("aging-template.csv", HEADERS, []);
  });
  IX.$("#aging-carry").addEventListener("input", render);
  IX.onCsvFile("aging-file", "aging-hint", function (text) {
    state.csvText = text;
    render();
  });

  render();
})();
