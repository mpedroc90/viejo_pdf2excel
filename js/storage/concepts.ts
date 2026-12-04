/* Chosen concept per template (localStorage): template key -> { DB?: concept, CR?: concept }. */
import type { ChosenConcepts } from "../domain/concepts.ts";
import type { BaseConcept, Oper } from "../types.ts";

var LS = "pdf2excel.conceptos";

export function readConcepts(): ChosenConcepts {
  try {
    var v = JSON.parse(localStorage.getItem(LS)!);
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch (e) { return {}; }
}

/* concept "" = remove the choice for that direction. */
export function setConcept(key: string, oper: Oper, concept: BaseConcept | "") {
  var c = readConcepts(), p = c[key] || {};
  if (concept) p[oper] = concept; else delete p[oper];
  if (Object.keys(p).length) c[key] = p; else delete c[key];
  try { localStorage.setItem(LS, JSON.stringify(c)); } catch (e) {}
  return c;
}
