/* Changes to what is saved about each template. Each function returns the part of UserData
   that changed; the data given is left as it was. */
import type { BaseConcept, Oper, ReviewState, SavedExamples, Template, UserData } from "../types.ts";

var MAX_EXAMPLES = 2;

/* status "" = remove the mark. */
export function setReview(data: Pick<UserData, "reviews">, key: string, status: ReviewState | ""): Pick<UserData, "reviews"> {
  var reviews = { ...data.reviews };
  if (status) reviews[key] = status; else delete reviews[key];
  return { reviews: reviews };
}

/* concept "" = remove the choice for that direction. */
export function setConcept(data: Pick<UserData, "concepts">, key: string, oper: Oper, concept: BaseConcept | ""): Pick<UserData, "concepts"> {
  var concepts = { ...data.concepts }, p = { ...concepts[key] };
  if (concept) p[oper] = concept; else delete p[oper];
  if (Object.keys(p).length) concepts[key] = p; else delete concepts[key];
  return { concepts: concepts };
}

/* templates: those of the PDF just read. The ones not in this PDF keep what was saved. */
export function saveExamples(
  data: Pick<UserData, "examples">, templates: (SavedExamples & Pick<Template, "key">)[]
): Pick<UserData, "examples"> {
  var examples = { ...data.examples };
  templates.forEach(function (p) {
    examples[p.key] = { ejemplos: p.ejemplos.slice(0, MAX_EXAMPLES), marcas: p.marcas, fechaSrc: p.fechaSrc, comercioSrc: p.comercioSrc };
  });
  return { examples: examples };
}
