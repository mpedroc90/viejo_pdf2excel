/* Concept of each row: the one chosen on its template if it is marked "Correcta";
   otherwise the one from rule-based classification (config.js), kept in autoConcept. */
import { transitConcept } from "../config.js";
import { isTransit } from "./classify.js";

export var operOf = function (r) { return r.debit != null ? "DB" : "CR"; };

/* ps: templates with "ids"; rev: template key -> "ok"|"mal"; chosen: template key -> {DB, CR}. */
export function applyConcepts(rows, templates, rev, chosen) {
  rows.forEach(function (r) {
    if (r.autoConcept == null) r.autoConcept = r.concept;
    r.concept = r.autoConcept;
  });
  templates.forEach(function (p) {
    var e = rev[p.key] === "ok" && chosen[p.key];
    if (!e) return;
    p.ids.forEach(function (i) {
      var r = rows[i], c = e[operOf(r)];
      if (c) r.concept = isTransit(r.date, r.obs) ? transitConcept(c) : c;
    });
  });
}
