/*
 * InventoryX tools — shared runtime
 * No dependencies. Works from a local file or any static host.
 */
(function (global) {
  "use strict";

  var IX = {};

  /* ------------------------------------------------------------------ *
   * DOM helpers
   * ------------------------------------------------------------------ */

  IX.$ = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  IX.$$ = function (selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  };

  IX.value = function (id) {
    var node = document.getElementById(id);
    return node ? node.value : "";
  };

  /** Read a numeric input, falling back only when it is blank or unreadable. */
  IX.numberOr = function (id, fallback) {
    var parsed = IX.parseNumber(IX.value(id));
    return parsed === null ? fallback : parsed;
  };

  IX.setValue = function (id, value) {
    var node = document.getElementById(id);
    if (node) node.value = value;
  };

  IX.escapeHtml = function (value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  IX.badge = function (label, tone) {
    var cls = "badge";
    if (tone === "good") cls += " badge--good";
    else if (tone === "warn") cls += " badge--warn";
    else if (tone === "bad") cls += " badge--bad";
    return '<span class="' + cls + '">' + IX.escapeHtml(label) + "</span>";
  };

  IX.emptyState = function (message) {
    return '<p class="empty">' + IX.escapeHtml(message) + "</p>";
  };

  IX.totals = function (label, value, tone) {
    var cls = "totals";
    if (tone === "danger") cls += " totals--danger";
    else if (tone === "good") cls += " totals--good";
    return (
      '<p class="' + cls + '"><span>' + IX.escapeHtml(label) +
      '</span><span class="leader" aria-hidden="true"></span>' +
      '<span class="amount">' + IX.escapeHtml(value) + "</span></p>"
    );
  };

  IX.stat = function (label, value, danger) {
    return (
      '<div class="stat' + (danger ? " stat--danger" : "") + '">' +
      '<p class="statLabel">' + IX.escapeHtml(label) + "</p>" +
      '<p class="statValue">' + IX.escapeHtml(value) + "</p></div>"
    );
  };

  IX.bar = function (label, percent, value, danger) {
    var width = IX.clamp(percent, 0, 100);
    return (
      '<div class="bar">' +
      '<span class="barLabel">' + IX.escapeHtml(label) + "</span>" +
      '<span class="barTrack"><span class="barFill' + (danger ? " barFill--danger" : "") +
      '" style="width:' + width.toFixed(1) + '%"></span></span>' +
      '<span class="barValue">' + IX.escapeHtml(value) + "</span></div>"
    );
  };

  /* ------------------------------------------------------------------ *
   * Numbers
   * ------------------------------------------------------------------ */

  IX.clamp = function (value, min, max) {
    return Math.min(Math.max(value, min), max);
  };

  IX.roundHalfUp = function (value) {
    return Math.floor(value + 0.5);
  };

  /** Parse a spreadsheet-style number; returns null when it is not readable. */
  IX.parseNumber = function (value) {
    if (value === undefined || value === null) return null;
    var text = String(value).trim();
    if (text === "") return null;
    text = text.replace(/^\$/, "").replace(/\s/g, "");
    if (text.charAt(text.length - 1) === "%") text = text.slice(0, -1);
    if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d*\.?\d+)(?:\.\d+)?$/.test(text)) return null;
    var parsed = Number(text.replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  };

  var moneyFormatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });

  var numberFormatters = {};

  IX.formatMoney = function (value) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    return moneyFormatter.format(value);
  };

  IX.formatNumber = function (value, digits) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    var places = digits || 0;
    if (!numberFormatters[places]) {
      numberFormatters[places] = new Intl.NumberFormat("en-US", {
        minimumFractionDigits: places,
        maximumFractionDigits: places,
      });
    }
    return numberFormatters[places].format(value);
  };

  IX.formatPct = function (value, digits) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    var places = digits === undefined ? 1 : digits;
    return (value * 100).toFixed(places) + "%";
  };

  /* ------------------------------------------------------------------ *
   * Dates (ISO yyyy-mm-dd, treated as local calendar dates)
   * ------------------------------------------------------------------ */

  IX.parseDate = function (value) {
    if (!value) return null;
    var text = String(value).trim();
    if (text === "") return null;
    var match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var hour = Number(match[4] || 0);
    var minute = Number(match[5] || 0);
    var second = Number(match[6] || 0);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    if (hour > 23 || minute > 59 || second > 59) return null;
    var date = new Date(year, month - 1, day, hour, minute, second);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return null;
    }
    return date;
  };

  IX.daysBetween = function (from, to) {
    var a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
    var b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.round((b - a) / 86400000);
  };

  IX.addDays = function (date, days) {
    var copy = new Date(date);
    copy.setDate(copy.getDate() + days);
    return copy;
  };

  IX.isoDate = function (date) {
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  };

  /* ------------------------------------------------------------------ *
   * CSV
   * ------------------------------------------------------------------ */

  IX.normalizeKey = function (value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/^\uFEFF/, "")
      .replace(/\u200B/g, "")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
  };

  IX.parseCsv = function (text) {
    var clean = String(text).replace(/^\uFEFF/, "");
    var rows = [];
    var field = "";
    var row = [];
    var inQuotes = false;

    for (var i = 0; i < clean.length; i += 1) {
      var char = clean.charAt(i);
      var next = clean.charAt(i + 1);

      if (inQuotes) {
        if (char === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (char === '"') {
          inQuotes = false;
        } else {
          field += char;
        }
        continue;
      }

      if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n") {
        row.push(field);
        field = "";
        if (row.some(function (cell) { return cell.trim() !== ""; })) rows.push(row);
        row = [];
      } else if (char !== "\r") {
        field += char;
      }
    }

    if (field !== "" || row.length > 0) {
      row.push(field);
      if (row.some(function (cell) { return cell.trim() !== ""; })) rows.push(row);
    }

    var headers = (rows.shift() || []).map(function (cell) { return cell.trim(); });
    return { headers: headers, rows: rows };
  };

  IX.toCsv = function (headers, rows) {
    function escapeCell(value) {
      var text = String(value === null || value === undefined ? "" : value);
      var isPlainNegative = text.charAt(0) === "-" && /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(text);
      if (/^[=+@]/.test(text) || (text.charAt(0) === "-" && !isPlainNegative)) {
        text = "'" + text;
      }
      return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }
    return [headers].concat(rows)
      .map(function (row) { return row.map(escapeCell).join(","); })
      .join("\r\n");
  };

  IX.pickColumn = function (headers, candidates) {
    var normalized = headers.map(IX.normalizeKey);
    for (var i = 0; i < candidates.length; i += 1) {
      var index = normalized.indexOf(IX.normalizeKey(candidates[i]));
      if (index !== -1) return index;
    }
    return -1;
  };

  IX.readCell = function (row, index) {
    if (index < 0) return "";
    return String(row[index] === null || row[index] === undefined ? "" : row[index]).trim();
  };

  /* ------------------------------------------------------------------ *
   * Statistics (linear interpolation, same as Excel PERCENTILE.INC)
   * ------------------------------------------------------------------ */

  IX.percentile = function (values, p) {
    if (values.length === 0) return null;
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    if (sorted.length === 1) return sorted[0];
    var position = 1 + (sorted.length - 1) * p;
    var lower = Math.floor(position);
    var upper = Math.ceil(position);
    var weight = position - lower;
    return sorted[lower - 1] + weight * (sorted[upper - 1] - sorted[lower - 1]);
  };

  IX.median = function (values) {
    return IX.percentile(values, 0.5);
  };

  IX.mean = function (values) {
    if (values.length === 0) return null;
    return values.reduce(function (sum, value) { return sum + value; }, 0) / values.length;
  };

  /* ------------------------------------------------------------------ *
   * Files
   * ------------------------------------------------------------------ */

  IX.downloadText = function (filename, text, type) {
    var blob = new Blob([text], { type: type || "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  IX.downloadCsv = function (filename, headers, rows) {
    IX.downloadText(filename, IX.toCsv(headers, rows));
  };

  /**
   * Wire a file input to a callback. The callback receives the file text and
   * file name. The input is cleared after each pick so the same file can be
   * chosen again.
   */
  IX.onCsvFile = function (inputId, hintId, callback) {
    var input = document.getElementById(inputId);
    if (!input) return;
    input.__readToken = 0;
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      if (!file) return;
      input.value = "";
      if (hintId) {
        var hint = document.getElementById(hintId);
        if (hint) hint.textContent = file.name;
      }
      var token = ++input.__readToken;
      file.text().then(function (text) {
        // Ignore a slow read that a newer file pick or paste has superseded.
        if (token !== input.__readToken) return;
        callback(text, file.name);
      });
    });
  };

  /** Invalidate any pending file read for an input (for example when pasting instead). */
  IX.cancelCsvFile = function (inputId) {
    var input = document.getElementById(inputId);
    if (input) input.__readToken = (input.__readToken || 0) + 1;
  };

  /** Re-render a container only when its markup actually changed. */
  IX.render = function (container, markup) {
    if (!container) return;
    if (container.__lastMarkup === markup) return;
    container.__lastMarkup = markup;
    container.innerHTML = markup;
  };

  /**
   * Attach a click handler to a button that may live inside re-rendered markup.
   * Calling this again replaces the previous handler instead of stacking them.
   */
  IX.onClick = function (button, handler) {
    if (!button) return;
    if (button.__ixClickHandler) button.removeEventListener("click", button.__ixClickHandler);
    button.__ixClickHandler = handler;
    button.addEventListener("click", handler);
  };

  global.IX = IX;
})(window);
