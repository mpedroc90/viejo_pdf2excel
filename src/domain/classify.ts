/* Reads the "Observaciones" text: concept, merchant, description and Tránsito. */
import { MERCHANTS, CONCEPT_RULES, merchantLabel } from "../config.ts";
import { stripAccents } from "../util.ts";
import type { BaseConcept, Fields, Oper } from "../types.ts";

/* A stretch of the text. */
interface Match { index: number; len: number; }
/* d is null when the date has only month and year. */
interface DateValue { d: number | null; m: number; y: number; }
interface ParsedDate extends DateValue { ambiguous?: DateValue[]; }
export interface DescriptionDate extends ParsedDate, Match { src: string; }
export interface DateCandidate extends Match { src: string; value: string; used: boolean; }
export interface ConceptCandidate extends Match { cat: BaseConcept; discarded: boolean; used: boolean; }

/* Strips accents character by character to keep the indexes of the original text. */
function stripAccentsKeepingPositions(t: string) { return t.replace(/[\u00C0-\u017F]/g, function (c) { return c.normalize("NFD")[0]; }); }

/* Rule that decides the concept and where it matches in the text: {cat, index, len} or null.
   oper: "DB" | "CR" | undefined (direction unknown: no filtering). */
export function matchConcept(o: string, oper?: Oper): (Match & { cat: BaseConcept }) | null {
  var t = stripAccentsKeepingPositions(o);
  for (var i = 0; i < CONCEPT_RULES.length; i++) {
    var c = CONCEPT_RULES[i];
    if (c.oper && oper && c.oper !== oper) continue;
    var m = t.match(c.re);
    if (m) return { cat: c.cat, index: m.index!, len: m[0].length };
  }
  return null;
}

export function conceptOf(o: string, oper?: Oper): BaseConcept {
  var m = matchConcept(o, oper);
  return m ? m.cat : "Otro";
}

/* Date carried by the description. Each entry: [name, regex, (match) => {d, m, y}].
   The first match wins, so they are listed by priority. The PDF cuts text
   mid-word and drops the ñ, hence the \s* and the "A.?O" in Mes.año. */
var yy = function (s: string) { return s.length === 2 ? 2000 + +s : +s; };
var dmy = function (m: RegExpMatchArray): DateValue { return { d: +m[1], m: +m[2], y: yy(m[3]) }; };

var PATTERNS: [string, RegExp, (m: RegExpMatchArray) => ParsedDate | null][] = [
  /* FECHA: 12.08.26 | FECHA:01.09.26. | DET PAGO FECHA 28.08.2026 (colon optional) */
  ["FECHA", /(?<![A-Z])FECHA\s*:?\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4}|\d{2})(?!\d)/i, dmy],
  /* FECHA CONTABLE: 04.09.2026 */
  ["FECHA_CONTABLE", /FECHA\s*CONTABLE\s*:?\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4}|\d{2})(?!\d)/i, dmy],
  /* FECHA PAGO 2026.09.01 (payroll, year first) */
  ["FECHA_PAGO_YMD", /FECHA\s*PAGO\s*:?\s*(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})(?!\d)/i,
    function (m) { return { d: +m[3], m: +m[2], y: +m[1] }; }],
  /* PERIODO A LIQUIDAR:31.08.2026 (budget contribution) */
  ["PERIODO_LIQUIDAR", /PERIODO\s*A\s*LIQUIDAR\s*:?\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4}|\d{2})(?!\d)/i, dmy],
  /* Fecha Pago:11.09.2026 (day first) */
  ["FECHA_PAGO_DMY", /FECHA\s*PAGO\s*:?\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})(?!\d)/i, dmy],
  /* Mes.año: 08.2026 (settlement) */
  ["MES_ANO", /MES\s*\.?\s*A.?O\s*:\s*(\d{1,2})\s*[./]\s*(\d{4})(?!\d)/i,
    function (m) { return { d: null, m: +m[1], y: +m[2] }; }],
  /* Compensación ... del día 300826 (ddmmyy with no separators; "día" comes out as "d a") */
  ["ENZONA_DIA", /\bDEL\s*D[IÍ\s]?A\s*:?\s*(\d{2})\s?(\d{2})\s?(\d{2})(?!\d)/i,
    function (m) { return { d: +m[1], m: +m[2], y: 2000 + +m[3] }; }],
  /* ADJUNTO TM 2026826 (yyyy + month and day without zeros) */
  ["TM", /(?<![A-Z])TM\s+(20\d{2})(\d{2,4})\b/i, function (m) { return tmDate(m[1], m[2]); }],
  /* VENCTO 31.08.26 (settlement date; last resort only) */
  ["VENCTO", /(?<![A-Z])VENCTO\s*:?\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4}|\d{2})(?!\d)/i, dmy],
  /* REF UNICA RU260909001964100026 (starts with yymmdd; last resort) */
  ["REF_UNICA_RU", /REF\s*UNICA\s*RU(\d{2})(\d{2})(\d{2})\d/i,
    function (m) { return { d: +m[3], m: +m[2], y: 2000 + +m[1] }; }]
];

/* Readable format of each date pattern (shown in the UI). */
export var DATE_FORMATS: Record<string, string> = {
  FECHA: "FECHA: dd.mm.aa | dd.mm.aaaa",
  FECHA_CONTABLE: "FECHA CONTABLE: dd.mm.aaaa",
  FECHA_PAGO_YMD: "FECHA PAGO aaaa.mm.dd",
  PERIODO_LIQUIDAR: "PERIODO A LIQUIDAR: dd.mm.aaaa",
  FECHA_PAGO_DMY: "Fecha Pago: dd.mm.aaaa",
  MES_ANO: "Mes.año: mm.aaaa (sin día)",
  ENZONA_DIA: "del día ddmmaa",
  TM: "TM aaaa + mes y día sin ceros",
  VENCTO: "VENCTO dd.mm.aa",
  REF_UNICA_RU: "REF UNICA RU aammdd…",
  SIN_PATRON: "fecha sin regla (no se usa)"
};

/* "826" -> 8/26, "94" -> 9/4, "1015" -> 10/15. Three digits can be ambiguous
   ("111" = 1/11 or 11/1): the first is returned and all of them in "ambiguous". */
function tmDate(y: string, md: string): ParsedDate | null {
  var ok = function (m: number, d: number) { return m >= 1 && m <= 12 && d >= 1 && d <= 31; };
  var c: { m: number; d: number }[] = [];
  if (md.length === 2) c.push({ m: +md[0], d: +md[1] });
  if (md.length === 4) c.push({ m: +md.slice(0, 2), d: +md.slice(2) });
  if (md.length === 3) {
    if (md[1] !== "0") c.push({ m: +md[0], d: +md.slice(1) });
    if (md[2] !== "0") c.push({ m: +md.slice(0, 2), d: +md[2] });
  }
  var v = c.filter(function (x) { return ok(x.m, x.d); }).map(function (x) { return { d: x.d, m: x.m, y: +y }; });
  if (!v.length) return null;
  return v.length === 1 ? v[0] : { d: v[0].d, m: v[0].m, y: v[0].y, ambiguous: v };
}

export function descriptionDate(o: string): DescriptionDate | null {
  for (var i = 0; i < PATTERNS.length; i++) {
    var m = o.match(PATTERNS[i][1]);
    if (!m) continue;
    var r = PATTERNS[i][2](m);
    if (r && r.m >= 1 && r.m <= 12) return Object.assign(r, { src: PATTERNS[i][0], index: m.index!, len: m[0].length });
  }
  return null;
}

var pad2 = function (n: number) { return n < 10 ? "0" + n : "" + n; };
export function fmtDate(r: DateValue) { return (r.d ? pad2(r.d) + "/" : "") + pad2(r.m) + "/" + r.y; }

function allMatches(re: RegExp, t: string) {
  return Array.from(t.matchAll(new RegExp(re.source, re.flags.replace("g", "") + "g")));
}
var overlaps = function (a: Match, b: Match) { return a.index < b.index + b.len && b.index < a.index + a.len; };

/* Every date seen in the text, used or not. Each one: {src, index, len, value, used}.
   "used" = the one descriptionDate picks. Those that fit no rule come out as SIN_PATRON. */
export function candidateDates(o: string): DateCandidate[] {
  var c: DateCandidate[] = [], pri = descriptionDate(o);
  PATTERNS.forEach(function (p) {
    allMatches(p[1], o).forEach(function (m) {
      if (!m[0]) return;
      var r = p[2](m), ok = r && r.m >= 1 && r.m <= 12;
      c.push({ src: p[0], index: m.index, len: m[0].length, value: ok ? fmtDate(r!) : "",
        used: !!(pri && pri.src === p[0] && pri.index === m.index) });
    });
  });
  allMatches(/(?<!\d)(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})(?!\d)/, o).forEach(function (m) {
    var x = { src: "SIN_PATRON", index: m.index, len: m[0].length, value: "", used: false };
    if (!c.some(function (y) { return overlaps(x, y); })) c.push(x);
  });
  return c;
}

/* Every concept rule that matches in the text. "discarded": the rule does not apply to that direction. */
export function candidateConcepts(o: string, oper?: Oper): ConceptCandidate[] {
  var t = stripAccentsKeepingPositions(o), pri = matchConcept(o, oper), c: ConceptCandidate[] = [];
  CONCEPT_RULES.forEach(function (r) {
    allMatches(r.re, t).forEach(function (m) {
      if (!m[0]) return;
      c.push({ cat: r.cat, index: m.index, len: m[0].length,
        discarded: !!(r.oper && oper && r.oper !== oper), used: !!(pri && pri.cat === r.cat && pri.index === m.index) });
    });
  });
  return c;
}

/* Tránsito: the description date falls in a different month than the row date. */
export function isTransit(date: string | null | undefined, obs: string | null | undefined) {
  var f = (date || "").match(/^\d{2}\/(\d{2})\/(\d{4})$/), d = descriptionDate(obs || "");
  return !!(f && d && (+f[1] !== d.m || +f[2] !== d.y));
}

/* Where the merchant comes from in the text: {index, len, src} or null. Same logic as fields():
   a known code (config.js) wins over the "COMERCIO: ... .DATOS BENEFI" field. */
export function matchMerchant(obs: string): (Match & { src: string }) | null {
  var o = obs.replace(/\s+/g, " ").trim(), r: (Match & { src: string }) | null = null;
  var com = o.match(/COMERCIO:\s*(.*?)\s*\.DATOS BENEFI/);
  if (com && com[1]) r = { index: com.index! + com[0].indexOf(com[1]), len: com[1].length, src: "COMERCIO:" };
  Object.keys(MERCHANTS).forEach(function (k) {
    var m = o.match(new RegExp(k, "i"));
    if (m) r = { index: m.index!, len: m[0].length, src: "código " + k };
  });
  return r;
}

export function fields(obs: string, oper?: Oper): Fields {
  var o = obs.replace(/\s+/g, " ").trim();
  var com: (string | null)[] | null = o.match(/COMERCIO:\s*(.*?)\s*\.DATOS BENEFI/);
  var pdfMerchant = com ? com[1]! : "", fixed = false;

  Object.keys(MERCHANTS).forEach(function (k) {
    var re = new RegExp(k, "i");
    if (re.test(o)) { com = [null, merchantLabel(k)]; fixed = true; }
  });

  var det = o.match(/\.DATOS BENEFI DET PAGO\s*(.*?)\s*\.DET PAGO/);
  var cardMatch = o.match(/Tarjeta\s*:\s*([0-9X]+)/);
  var desc: string;
  if (det) desc = det[1].split(/\s*Tarjeta\s*:/)[0].trim();
  else if (/COMISION\s+POR\s+ACREDITACION/i.test(o)) desc = "Comision por acreditacion de nomina";
  else if (/COBRO\s+POR\s+COMISION/i.test(o)) desc = "Comision por cobro a comercio";
  else if (/COMISION\s+POR\s+TRANSFERENCIA/i.test(o)) desc = "Comision por transferencia";
  else if (/^NOMINA/i.test(o)) desc = "Nomina";
  else if (/BONIFICACION|BONIF\s+A\s+COMERCIO/i.test(o)) desc = "Bonificación";
  else if (/TRANSFERENCIA\s*AUTOMATICA|TRANSF\.?\s*AUTOMATICA/i.test(o)) desc = "Transferencia automática";
  else desc = o.slice(0, 140);
  if (cardMatch) desc += " | Tarjeta " + cardMatch[1];
  var merchant = com ? com[1]! : "";
  return { desc: desc, merchant: merchant, pdfMerchant: pdfMerchant, fixedMerchant: fixed, concept: conceptOf(o, oper), obs: o };
}
