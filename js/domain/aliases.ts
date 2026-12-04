/* Merchant aliases.
   PDF merchants missing from MERCHANTS: the user links them to a known
   one or ignores them. Saved by normalised name. */
import { MERCHANTS, merchantLabel } from "../config.ts";
import { stripAccents } from "../util.ts";
import type { Aliases, Row, UserData } from "../types.ts";

/* A PDF name still to be linked; n = operations that carry it. */
export interface PendingMerchant { key: string; name: string; n: number; }
type MerchantRow = Pick<Row, "merchant" | "pdfMerchant" | "fixedMerchant">;

function aliasKey(t: string) { return stripAccents(t).replace(/\s+/g, " ").trim().toUpperCase(); }

/* Known code that a PDF name points to, or null. */
function aliasOf(alias: Aliases, name: string) {
  var a = alias[aliasKey(name)];
  return a && MERCHANTS[a.codigo] ? a.codigo : null;
}

/* Returns the statement with new rows; the one given is left as it was. */
export function applyAliases<R extends MerchantRow, S extends { rows: R[] }>(
  data: S & { rows: R[] }, user: Pick<UserData, "aliases">
): S {
  var rows = data.rows.map(function (r) {
    if (r.fixedMerchant || !r.pdfMerchant) return { ...r };
    var k = aliasOf(user.aliases, r.pdfMerchant);
    return { ...r, merchant: k ? merchantLabel(k) : r.pdfMerchant };
  });
  return { ...data, rows: rows };
}

/* PDF names with no known merchant, no alias and not ignored. */
export function unmatchedMerchants(data: { rows: MerchantRow[] }, user: Pick<UserData, "aliases" | "ignored">) {
  var seen: Record<string, PendingMerchant> = {}, out: PendingMerchant[] = [];
  data.rows.forEach(function (r) {
    if (r.fixedMerchant || !r.pdfMerchant) return;
    var c = aliasKey(r.pdfMerchant);
    if (aliasOf(user.aliases, r.pdfMerchant) || user.ignored.indexOf(c) !== -1) return;
    if (!seen[c]) { seen[c] = { key: c, name: r.pdfMerchant, n: 0 }; out.push(seen[c]); }
    seen[c].n++;
  });
  return out;
}

/* The user's choice, as the part of UserData that changes. codes[i] is the code chosen for
   pending[i] ("" = ignore); without codes all are ignored. */
export function saveChoice(
  user: Pick<UserData, "aliases" | "ignored">, pending: Pick<PendingMerchant, "key" | "name">[], codes?: string[] | null
): Pick<UserData, "aliases" | "ignored"> {
  var aliases = { ...user.aliases }, ignored = user.ignored.slice();
  pending.forEach(function (p, i) {
    var k = codes ? codes[i] : "";
    if (k && MERCHANTS[k]) {
      aliases[p.key] = { codigo: k, comercio: merchantLabel(k), pdf: p.name };
      var j = ignored.indexOf(p.key);
      if (j !== -1) ignored.splice(j, 1);
    } else if (ignored.indexOf(p.key) === -1) {
      ignored.push(p.key);
    }
  });
  return { aliases: aliases, ignored: ignored };
}
