/* What the Templates tab shows, computed from the templates and the saved reviews and concepts. */
import { stripAccents } from "../util.ts";
import type { BaseConcept, Oper, SavedExamples, Span, Template, UserData, Warning } from "../types.ts";

export const DIRECTIONS: [Oper, string][] = [["DB", "Débito"], ["CR", "Crédito"]];

export type Filter = "all" | "pending" | "warnings" | "mal" | "ok";
export interface Query {
  filter: Filter;
  /* Search text as typed. */
  q: string;
  /* "" = any. */
  concept: string;
  /* "" = any, "none" = without warnings. */
  warning: string;
}

type Marks = Pick<UserData, "reviews" | "concepts">;

/* Templates with a saved mark or concept, with no PDF: only their pattern is known. */
export function savedTemplates(user: Pick<UserData, "reviews" | "concepts" | "examples">): Template[] {
  const keys = new Set(Object.keys(user.reviews).concat(Object.keys(user.concepts)));
  return [...keys].map(function (key) {
    const tokens = key.split(" "), c = user.concepts[key] || {};
    const g: Partial<SavedExamples> = user.examples[key] || {};
    return {
      key: key, tokens: tokens, marcas: g.marcas || tokens.map(() => []), n: 0, cr: 0, db: 0,
      concept: c.DB || c.CR || "", ids: [], auto: { DB: c.DB || "", CR: c.CR || "" },
      fechaSrc: g.fechaSrc || "", comercioSrc: g.comercioSrc || "", sample: "", ejemplos: g.ejemplos || [],
      warnings: [], savedOnly: true
    };
  });
}

/* Concept used for a direction: the chosen one (only if the template is "Correcta") or the rule-based one. */
export function effectiveConcept(p: Template, oper: Oper, user: Marks): BaseConcept | "" {
  const e = user.reviews[p.key] === "ok" && user.concepts[p.key];
  return (e && e[oper]) || p.auto[oper];
}

export function conceptsOf(p: Template, user: Marks): BaseConcept[] {
  const out: BaseConcept[] = [];
  DIRECTIONS.forEach(function ([oper]) {
    const k = effectiveConcept(p, oper, user);
    if (k && !out.includes(k)) out.push(k);
  });
  return out;
}

/* Two templates overlap if one same text could fit both: same length and,
   at each position, equal or "<*>" in one of them. */
function compatible(a: Template, b: Template) {
  if (a.tokens.length !== b.tokens.length) return false;
  return a.tokens.every((t, i) => t === "<*>" || b.tokens[i] === "<*>" || t === b.tokens[i]);
}

/* Per template, the indexes of the ones that overlap it. */
export function findClashes(templates: Template[]): number[][] {
  const clashes: number[][] = templates.map(() => []);
  templates.forEach(function (p, i) {
    for (let j = i + 1; j < templates.length; j++) {
      if (compatible(p, templates[j]!)) { clashes[i]!.push(j); clashes[j]!.push(i); }
    }
  });
  return clashes;
}

/* Conflict warnings: overlapping templates that give another concept in the same direction. */
export function conflicts(p: Template, others: Template[], user: Marks): string[] {
  const out: string[] = [];
  others.forEach(function (q) {
    DIRECTIONS.forEach(function ([oper, label]) {
      const a = effectiveConcept(p, oper, user), b = effectiveConcept(q, oper, user);
      if (p.auto[oper] && q.auto[oper] && a !== b) {
        out.push("En conflicto con la plantilla «" + q.key.split(" ").slice(0, 8).join(" ") +
          "…» (" + label + ": " + a + " ≠ " + b + ")");
      }
    });
  });
  return out;
}

function normalise(t: string) { return stripAccents(t).toLowerCase(); }

/* Text searched: template, concept and the examples with what was extracted from them. */
export function haystack(p: Template) {
  return normalise([p.key, p.auto.DB, p.auto.CR].concat(p.ejemplos.map(
    (e) => [e.texto, e.concepto, e.fecha, e.comercio].join(" ")
  )).join(" "));
}

/* text: haystack(p), passed in so it is computed only once. */
export function isVisible(p: Template, text: string, query: Query, user: Marks) {
  const status = user.reviews[p.key];
  const q = normalise(query.q).trim();
  if (q && q.split(/\s+/).some((w) => !text.includes(w))) return false;
  if (query.concept && !(conceptsOf(p, user) as string[]).includes(query.concept)) return false;
  if (query.warning && (query.warning === "none" ? p.warnings.length : !p.warnings.includes(query.warning as Warning))) return false;
  switch (query.filter) {
    case "pending": return !status;
    case "warnings": return p.warnings.length > 0;
    case "mal": return status === "mal";
    case "ok": return status === "ok";
    default: return true;
  }
}

/* How many templates have each concept and each warning, for the selectors. */
export function counts(templates: Template[], user: Marks) {
  const concepts: Record<string, number> = {}, warnings: Record<string, number> = {};
  let noWarnings = 0;
  templates.forEach(function (p) {
    conceptsOf(p, user).forEach((k) => { concepts[k] = (concepts[k] || 0) + 1; });
    if (!p.warnings.length) noWarnings++;
    p.warnings.forEach((a) => { warnings[a] = (warnings[a] || 0) + 1; });
  });
  return { concepts: concepts, warnings: warnings, noWarnings: noWarnings };
}

/* A text cut where the set of highlights changes. */
export function segments(text: string, spans: Span[]) {
  const marks: string[][] = Array.from({ length: text.length }, () => []);
  spans.forEach(function (sp) { for (let i = sp.s; i < sp.e && i < text.length; i++) marks[i]!.push(sp.c); });
  const out: { text: string; marks: string[] }[] = [];
  for (let i = 0; i < text.length;) {
    let j = i;
    const k = marks[i]!.join(" ");
    while (j < text.length && marks[j]!.join(" ") === k) j++;
    out.push({ text: text.slice(i, j), marks: marks[i]! });
    i = j;
  }
  return out;
}
