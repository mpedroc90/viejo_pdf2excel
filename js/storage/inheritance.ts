/* Templates of a PDF against the already known ones (localStorage). Drain generalises differently per PDF,
   so an already reviewed template may come out with another shape. If the new template and a saved one
   cover or resemble each other, the new one inherits its mark and concept and is no longer pending; the
   saved ones it replaces are removed. If the inherited ones contradict each other, it stays "Corregir". */
import { similarity, align } from "../domain/drain.ts";
import { readReviews, setReview } from "./reviews.ts";
import { readConcepts, setConcept } from "./concepts.ts";
import { readExamples, removeExamples } from "./examples.ts";
import type { BaseConcept, ReviewState, Template, Warning } from "../types.ts";

interface Pattern { tpl: string[]; multi: boolean[]; }
type Candidate = Pick<Template, "key" | "tokens" | "multi">;

var THRESHOLD = 0.5, WILD = "<*>";

/* Tokens of a saved key, with consecutive "<*>" collapsed (multi = covers one or more tokens). */
function patternOf(key: string): Pattern {
  var tpl: string[] = [], multi: boolean[] = [];
  key.split(" ").forEach(function (t) {
    if (t === WILD && tpl.length && tpl[tpl.length - 1] === WILD) multi[multi.length - 1] = true;
    else { tpl.push(t); multi.push(false); }
  });
  return { tpl: tpl, multi: multi };
}

/* One pattern covers another if its "<*>" absorb the other's text and at least half of its tokens are fixed. */
function covers(a: Pattern, b: Pattern) {
  var fixed = a.tpl.filter(function (t) { return t !== WILD; }).length;
  return fixed * 2 >= a.tpl.length && !!align(a.tpl, a.multi, b.tpl);
}

function related(p: Candidate, g: Pattern) {
  var a = { tpl: p.tokens, multi: p.multi || p.tokens.map(function () { return false; }) };
  return covers(a, g) || covers(g, a) || similarity(a.tpl, g.tpl) >= THRESHOLD;
}

/* Returns template key -> "heredada" (got the mark of saved templates), "conflicto-herencia" (those
   marks contradicted each other), or "nueva" (resembles no saved one); templates with none of these
   are left out. Call before saving examples. */
export function inheritTemplates(templates: Candidate[]): Record<string, Warning> {
  var rev = readReviews(), con = readConcepts(), saved: Record<string, boolean> = {};
  var warnings: Record<string, Warning> = {};
  [rev, con, readExamples()].forEach(function (m: object) { Object.keys(m).forEach(function (k) { saved[k] = true; }); });
  var keys = Object.keys(saved);
  if (!keys.length) return warnings;
  var current: Record<string, boolean> = {};
  templates.forEach(function (p) { current[p.key] = true; });
  var orphans = keys.filter(function (k) { return !current[k]; }).map(function (k) { return { key: k, pat: patternOf(k) }; });
  var replaced: Record<string, boolean> = {};
  templates.forEach(function (p) {
    if (saved[p.key]) return;
    var rel = orphans.filter(function (g) { return related(p, g.pat); });
    if (!rel.length) { warnings[p.key] = "nueva"; return; }
    rel.forEach(function (g) { replaced[g.key] = true; });
    var statuses: ReviewState[] = [], chosen: Record<"DB" | "CR", BaseConcept[]> = { DB: [], CR: [] };
    rel.forEach(function (g) {
      if (rev[g.key] && statuses.indexOf(rev[g.key]) < 0) statuses.push(rev[g.key]);
      (["DB", "CR"] as const).forEach(function (o) {
        var c = con[g.key] && con[g.key][o];
        if (c && chosen[o].indexOf(c) < 0) chosen[o].push(c);
      });
    });
    var clash = statuses.length > 1 || chosen.DB.length > 1 || chosen.CR.length > 1;
    if (statuses.length) setReview(p.key, clash ? "mal" : statuses[0]!);
    else if (clash) setReview(p.key, "mal");
    (["DB", "CR"] as const).forEach(function (o) { if (chosen[o].length === 1) setConcept(p.key, o, chosen[o][0]); });
    warnings[p.key] = clash ? "conflicto-herencia" : "heredada";
  });
  /* Saved ones that now have an heir are removed; the rest are kept. */
  Object.keys(replaced).forEach(function (k) {
    setReview(k, "");
    (["DB", "CR"] as const).forEach(function (o) { setConcept(k, o, ""); });
    removeExamples(k);
  });
  return warnings;
}

/* New templates carrying the warnings inheritTemplates returned. */
export function withWarnings<T extends Pick<Template, "key" | "warnings">>(templates: T[], added: Record<string, Warning>): T[] {
  return templates.map(function (p) {
    var w = added[p.key];
    return w ? { ...p, warnings: p.warnings.concat(w) } : p;
  });
}
