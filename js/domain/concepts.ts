/* Concept of each row: the one chosen on its template if it is marked "Correcta";
   otherwise the one from rule-based classification (config.js), kept in autoConcept. */
import { transitConcept } from "../config.ts";
import { isTransit } from "./classify.ts";
import type { BaseConcept, Oper, ReviewState, Row, Template } from "../types.ts";

/* Chosen concept per template and direction, as saved. */
export type ChosenConcepts = Record<string, Partial<Record<Oper, BaseConcept>>>;

export var operOf = function (r: Pick<Row, "debit">): Oper { return r.debit != null ? "DB" : "CR"; };

/* ps: templates with "ids"; rev: template key -> "ok"|"mal"; chosen: template key -> {DB, CR}.
   Returns new rows, in the same order; the ones given are left as they were. */
export function applyConcepts<R extends Pick<Row, "concept" | "autoConcept" | "debit" | "date" | "obs">>(
  rows: R[], templates: Pick<Template, "key" | "ids">[],
  rev: Record<string, ReviewState>, chosen: ChosenConcepts
): R[] {
  var out = rows.map(function (r) {
    var auto = r.autoConcept == null ? r.concept : r.autoConcept;
    return { ...r, autoConcept: auto, concept: auto };
  });
  templates.forEach(function (p) {
    var e = rev[p.key] === "ok" && chosen[p.key];
    if (!e) return;
    var byOper = e;
    p.ids.forEach(function (i) {
      var r = out[i], c = byOper[operOf(r)];
      if (c) r.concept = isTransit(r.date, r.obs) ? transitConcept(c) : c;
    });
  });
  return out;
}
