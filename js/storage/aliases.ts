/* Merchant aliases (localStorage).
   PDF merchants missing from MERCHANTS: the user links them to a known
   one or ignores them. Saved by normalised name. */
import { MERCHANTS, merchantLabel } from "../config.ts";
import { stripAccents } from "../util.ts";
import type { Row } from "../types.ts";

/* Saved in pdf2excel.alias, by normalised PDF name. */
type Aliases = Record<string, { codigo: string; comercio: string; pdf: string }>;
/* A PDF name still to be linked; n = operations that carry it. */
export interface PendingMerchant { key: string; name: string; n: number; }
type MerchantRow = Pick<Row, "merchant" | "pdfMerchant" | "fixedMerchant">;

var LS_ALIAS = "pdf2excel.alias", LS_IGNORED = "pdf2excel.ignorados";

function readStore<T extends object>(key: string, def: T): T {
  try {
    var v = JSON.parse(localStorage.getItem(key)!);
    return v && typeof v === "object" && Array.isArray(v) === Array.isArray(def) ? v : def;
  } catch (e) { return def; }
}
function writeStore(key: string, val: unknown) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}
function aliasKey(t: string) { return stripAccents(t).replace(/\s+/g, " ").trim().toUpperCase(); }

/* Known code that a PDF name points to, or null. */
function aliasOf(alias: Aliases, name: string) {
  var a = alias[aliasKey(name)];
  return a && MERCHANTS[a.codigo] ? a.codigo : null;
}

/* Returns the statement with new rows; the one given is left as it was. */
export function applyAliases<R extends MerchantRow, S extends { rows: R[] }>(data: S & { rows: R[] }): S {
  var alias = readStore<Aliases>(LS_ALIAS, {});
  var rows = data.rows.map(function (r) {
    if (r.fixedMerchant || !r.pdfMerchant) return { ...r };
    var k = aliasOf(alias, r.pdfMerchant);
    return { ...r, merchant: k ? merchantLabel(k) : r.pdfMerchant };
  });
  return { ...data, rows: rows };
}

/* PDF names with no known merchant, no alias and not ignored. */
export function unmatchedMerchants(data: { rows: MerchantRow[] }) {
  var alias = readStore<Aliases>(LS_ALIAS, {}), ignored = readStore<string[]>(LS_IGNORED, []);
  var seen: Record<string, PendingMerchant> = {}, out: PendingMerchant[] = [];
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
export function saveChoice(pending: Pick<PendingMerchant, "key" | "name">[], codes?: string[] | null) {
  var alias = readStore<Aliases>(LS_ALIAS, {}), ignored = readStore<string[]>(LS_IGNORED, []);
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
