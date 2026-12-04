/* Merchant aliases (localStorage).
   PDF merchants missing from MERCHANTS: the user links them to a known
   one or ignores them. Saved by normalised name. */
import { MERCHANTS, merchantLabel } from "../config.ts";
import { stripAccents } from "../util.ts";

var LS_ALIAS = "pdf2excel.alias", LS_IGNORED = "pdf2excel.ignorados";

function readStore(key, def) {
  try {
    var v = JSON.parse(localStorage.getItem(key));
    return v && typeof v === "object" && Array.isArray(v) === Array.isArray(def) ? v : def;
  } catch (e) { return def; }
}
function writeStore(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}
function aliasKey(t) { return stripAccents(t).replace(/\s+/g, " ").trim().toUpperCase(); }

/* Known code that a PDF name points to, or null. */
function aliasOf(alias, name) {
  var a = alias[aliasKey(name)];
  return a && MERCHANTS[a.codigo] ? a.codigo : null;
}

export function applyAliases(data) {
  var alias = readStore(LS_ALIAS, {});
  data.rows.forEach(function (r) {
    if (r.fixedMerchant || !r.pdfMerchant) return;
    var k = aliasOf(alias, r.pdfMerchant);
    r.merchant = k ? merchantLabel(k) : r.pdfMerchant;
  });
  return data;
}

/* PDF names with no known merchant, no alias and not ignored. */
export function unmatchedMerchants(data) {
  var alias = readStore(LS_ALIAS, {}), ignored = readStore(LS_IGNORED, []), seen = {}, out = [];
  data.rows.forEach(function (r) {
    if (r.fixedMerchant || !r.pdfMerchant) return;
    var c = aliasKey(r.pdfMerchant);
    if (aliasOf(alias, r.pdfMerchant) || ignored.indexOf(c) !== -1) return;
    if (!seen[c]) { seen[c] = { key: c, name: r.pdfMerchant, n: 0 }; out.push(seen[c]); }
    seen[c].n++;
  });
  return out;
}

/* Saves the user's choice. codes[i] is the code chosen for pending[i]
   ("" = ignore); without codes all are ignored. */
export function saveChoice(pending, codes) {
  var alias = readStore(LS_ALIAS, {}), ignored = readStore(LS_IGNORED, []);
  pending.forEach(function (p, i) {
    var k = codes ? codes[i] : "";
    if (k && MERCHANTS[k]) {
      alias[p.key] = { codigo: k, comercio: merchantLabel(k), pdf: p.name };
      var j = ignored.indexOf(p.key);
      if (j !== -1) ignored.splice(j, 1);
    } else if (ignored.indexOf(p.key) === -1) {
      ignored.push(p.key);
    }
  });
  writeStore(LS_ALIAS, alias);
  writeStore(LS_IGNORED, ignored);
}
