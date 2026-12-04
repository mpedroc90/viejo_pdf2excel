/* Aggregates for the on-screen summary: by concept and by merchant. */
import { ALL_CONCEPTS } from "../config.js";
import { conceptOf } from "./classify.js";
import { round2 } from "../util.js";

var NO_MERCHANT = "Sin comercio asociado";

function add(map, key, r) {
  var g = map[key] || (map[key] = { k: key, n: 0, cr: 0, db: 0 });
  g.n++; g.cr += r.credit || 0; g.db += r.debit || 0;
}

function finish(g) { g.cr = round2(g.cr); g.db = round2(g.db); g.net = round2(g.cr - g.db); return g; }

export function summarize(data) {
  var byConcept = {}, byMerchant = {};
  data.rows.forEach(function (r) {
    add(byConcept, r.concept || conceptOf(r.obs || r.desc), r);
    add(byMerchant, r.merchant || NO_MERCHANT, r);
  });
  var concepts = ALL_CONCEPTS.filter(function (c) { return byConcept[c]; })
    .concat(Object.keys(byConcept).filter(function (c) { return ALL_CONCEPTS.indexOf(c) === -1; }))
    .map(function (c) { return finish(byConcept[c]); });
  var merchants = Object.keys(byMerchant).sort(function (a, b) {
    if (a === NO_MERCHANT) return 1;
    if (b === NO_MERCHANT) return -1;
    return a.localeCompare(b, "es");
  }).map(function (c) { return finish(byMerchant[c]); });
  return { concepts: concepts, merchants: merchants };
}
