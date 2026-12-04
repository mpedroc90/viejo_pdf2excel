import { TRANSIT } from "../config.ts";
import { matchConcept, descriptionDate, matchMerchant, fields, fmtDate, candidateDates, candidateConcepts } from "./classify.ts";
import type { Alternative, BaseConcept, Example, Mark, Oper, Row, Span, Template, Warning } from "../types.ts";

interface DrainOptions { depth?: number; sim?: number; maxChildren?: number; }
/* A group of rows while the tree is built, and after the merge pass. */
interface Group { tpl: string[]; ids: number[]; }
interface Cluster extends Group { multi: boolean[]; }
interface TreeNode { kids: Record<string, TreeNode>; list?: Group[]; }
/* A token with its span [s, e) in the original text. */
interface Token { t: string; s: number; e: number; }
/* A piece of the text before pieces are joined into tokens. */
type Piece = { ws: true; sep?: boolean } | (Token & { ws?: false; wild?: boolean; sep?: boolean });
/* The row data templates are built from. */
export type TemplateRow = Pick<Row, "obs" | "date" | "debit" | "credit"> &
  Partial<Pick<Row, "desc" | "concept" | "autoConcept">>;

/* Drain (He et al., 2017): groups similar texts into templates using a fixed-depth tree.
   Root → token count → first (depth-2) tokens → leaf with groups; in the leaf the most
   similar group wins if it exceeds "sim". Tokens that differ become "<*>". */
var WILD = "<*>";

export function drain(opts?: DrainOptions) {
  var o = opts || {};
  var depth = Math.max(3, o.depth || 4), sim = o.sim == null ? 0.5 : o.sim, maxChildren = o.maxChildren || 100;
  var root: Record<number, TreeNode> = {}, clusters: Group[] = [];

  var hasDigit = function (t: string) { return /\d/.test(t); };

  function seqDist(tpl: string[], toks: string[]) {
    var same = 0, wild = 0;
    for (var i = 0; i < tpl.length; i++) {
      if (tpl[i] === WILD) wild++;
      else if (tpl[i] === toks[i]) same++;
    }
    return { sim: same / tpl.length, wild: wild };
  }

  function leafFor(toks: string[], create: boolean): TreeNode | null {
    var node = root[toks.length];
    if (!node) { if (!create) return null; node = root[toks.length] = { kids: {} }; }
    var n = Math.min(depth - 2, toks.length);
    for (var i = 0; i < n; i++) {
      var key = hasDigit(toks[i]) ? WILD : toks[i], next = node.kids[key];
      if (!next) {
        if (!create) return null;
        if (!node.kids[key] && Object.keys(node.kids).length >= maxChildren) key = WILD;
        next = node.kids[key] || (node.kids[key] = { kids: {} });
      }
      node = next;
    }
    return node;
  }

  function add(toks: string[], id: number): Group {
    var leaf = leafFor(toks, true)!, best: Group | null = null as Group | null, bs = -1, bw = -1;
    leaf.list = leaf.list || [];
    leaf.list.forEach(function (c) {
      var d = seqDist(c.tpl, toks);
      if (d.sim > bs || (d.sim === bs && d.wild > bw)) { best = c; bs = d.sim; bw = d.wild; }
    });
    if (best && bs >= sim) {
      for (var i = 0; i < toks.length; i++) if (best.tpl[i] !== toks[i]) best.tpl[i] = WILD;
      best.ids.push(id);
      return best;
    }
    var c: Group = { tpl: toks.slice(), ids: [id] };
    leaf.list.push(c); clusters.push(c);
    return c;
  }

  /* Second pass: Drain does not rejoin groups already created, and row order decides what
     gets generalised first. First, consecutive "<*>" in each template are collapsed (multi[i] = that
     "<*>" covers one or more tokens). Then groups are merged:
     a) same length, similar (sim) and not contradicting: where both have text, it is the same;
     b) when the pattern of one covers the other (its "<*>" absorb the other's text), if that pattern
        has at least half of its tokens fixed. */
  function mergeClusters(list: Group[]): Cluster[] {
    var cs = list.map(function (c) {
      var tpl: string[] = [], multi: boolean[] = [];
      c.tpl.forEach(function (t) {
        if (t === WILD && tpl.length && tpl[tpl.length - 1] === WILD) multi[multi.length - 1] = true;
        else { tpl.push(t); multi.push(false); }
      });
      return { tpl: tpl, multi: multi, ids: c.ids.slice() };
    });
    var contradicts = function (a: string[], b: string[]) {
      return a.some(function (t, i) { return t !== WILD && b[i] !== WILD && t !== b[i]; });
    };
    var absorb = function (a: Cluster, b: Cluster, tpl: string[], multi: boolean[]) {
      a.tpl = tpl; a.multi = multi;
      a.ids = a.ids.concat(b.ids).sort(function (x, y) { return x - y; });
    };
    for (;;) {
      var best: [number, number] | null = null, bs = -1, i, j;
      for (i = 0; i < cs.length; i++) {
        for (j = i + 1; j < cs.length; j++) {
          if (cs[i].tpl.length !== cs[j].tpl.length || contradicts(cs[i].tpl, cs[j].tpl)) continue;
          var sm = similarity(cs[i].tpl, cs[j].tpl);
          if (sm >= sim && sm > bs) { best = [i, j]; bs = sm; }
        }
      }
      if (best) {
        var x = cs[best[0]], y = cs[best[1]];
        absorb(x, y, x.tpl.map(function (t, k) { return t === y.tpl[k] ? t : WILD; }),
          x.multi.map(function (m, k) { return m || y.multi[k]; }));
        cs.splice(best[1], 1);
        continue;
      }
      for (i = 0; i < cs.length && !best; i++) {
        for (j = 0; j < cs.length && !best; j++) {
          if (i !== j && covers(cs[i], cs[j].tpl)) best = [i, j];
        }
      }
      if (!best) return cs;
      absorb(cs[best[0]], cs[best[1]], cs[best[0]].tpl, cs[best[0]].multi);
      cs.splice(best[1], 1);
    }
  }

  return { add: add, clusters: function () { return mergeClusters(clusters); } };
}

/* Masks the variable parts (dates, cards, references, amounts) and splits into tokens.
   Each token keeps its span [s, e) in the original text, so it can be highlighted. */
export function tokensPos(text: string): Token[] {
  var t = String(text || ""), ps: Piece[] = [];
  /* The merchant name (COMERCIO: ... .DATOS BENEFI) is a single variable field, however many words it has. */
  var nm = t.match(/(?<=COMERCIO:)\s*.*?(?=\s*\.DATOS BENEFI)/), a = -1, b = -1;
  if (nm && nm[0].trim()) { a = nm.index! + nm[0].length - nm[0].trimStart().length; b = nm.index! + nm[0].trimEnd().length; }
  if (a < 0) scan(t, 0, t.length, ps);
  else {
    scan(t, 0, a, ps);
    ps.push({ ws: true }, { t: WILD, s: a, e: b, wild: true }, { ws: true });
    scan(t, b, t.length, ps);
  }
  var toks: Token[] = [], cur: Token | null = null;
  ps.forEach(function (p) {
    if (p.ws) { cur = null; return; }
    if (cur) { cur.t += p.t; cur.e = p.e; } else { cur = { t: p.t, s: p.s, e: p.e }; toks.push(cur); }
  });
  /* Several "<*>" in a row are just one: so a 2-word name and a 3-word one give the same template. */
  var out: Token[] = [];
  toks.forEach(function (k) {
    var prev = out[out.length - 1];
    if (prev && prev.t === WILD && k.t === WILD) prev.e = k.e; else out.push(k);
  });
  return out;
}

/* Splits [from, to) of the text into pieces for tokensPos; spans stay in full-text coordinates. */
function scan(t: string, from: number, to: number, ps: Piece[]) {
  var re = /(\d[\dXx.\/,-]*)|([:=])|(\s+)|([^\s:=\d]+)/g, m, seg = t.slice(from, to);
  while ((m = re.exec(seg))) {
    var s = from + m.index, e = s + m[0].length;
    if (m[1]) {
      var n = ps.length;
      while (n > 0 && ps[n - 1].ws) n--;
      var last = ps[n - 1];
      if (n > 0 && n < ps.length && !last.ws && last.wild && !ps[ps.length - 1].sep) { last.e = e; ps.length = n; }
      else ps.push({ t: WILD, s: s, e: e, wild: true });
    } else if (m[2]) { ps.push({ t: m[0], s: s, e: e }); ps.push({ ws: true, sep: true }); }
    else if (m[3]) ps.push({ ws: true });
    else ps.push({ t: m[0], s: s, e: e });
  }
}

export function tokenize(text: string) { return tokensPos(text).map(function (k) { return k.t; }); }

/* Indexes of the (template) tokens that touch the span [index, index+len) of the text. */
function tokensIn(toks: Token[], index: number, len: number) {
  var r: number[] = [];
  toks.forEach(function (k, i) { if (k.s < index + len && k.e > index) r.push(i); });
  return r;
}

/* What is extracted from a text and from where: spans to highlight + resulting values.
   "alt": other dates in the text and concepts other than the chosen one, not used by the algorithm;
   "dif" = its value would change the result. */
function extract(r: TemplateRow): Example {
  var text = r.obs || r.desc!, oper: Oper = r.debit != null ? "DB" : "CR";
  var cm = matchConcept(text, oper), fd = descriptionDate(text), cc = matchMerchant(text), spans: Span[] = [], alt: Alternative[] = [];
  if (cm) spans.push({ s: cm.index, e: cm.index + cm.len, c: "con" });
  if (fd) spans.push({ s: fd.index, e: fd.index + fd.len, c: "fec" });
  if (cc) spans.push({ s: cc.index, e: cc.index + cc.len, c: "com" });
  var date = fd ? fmtDate(fd) : "", com = fields(text, oper).merchant;
  var put = function (type: "fec" | "con", x: { index: number; len: number; src?: string }, value: string, differs: boolean, note: string) {
    spans.push({ s: x.index, e: x.index + x.len, c: `alt-${type}` });
    alt.push({ tipo: type, texto: text.substr(x.index, x.len), src: x.src || "", valor: value, dif: differs, nota: note || "" });
  };
  candidateDates(text).forEach(function (x) {
    if (!x.used) put("fec", x, x.value, x.value !== date, x.src === "SIN_PATRON" ? "sin regla" : "");
  });
  candidateConcepts(text, oper).forEach(function (x) {
    if (!x.used && x.cat !== (cm ? cm.cat : "Otro")) put("con", x, x.cat, true, x.discarded ? "no aplica a " + oper : "regla de menor prioridad");
  });
  return {
    texto: text, spans: spans, alt: alt, fechaFila: r.date || "",
    concepto: cm ? cm.cat : "Otro", conceptoTxt: cm ? text.substr(cm.index, cm.len) : "",
    fechaTxt: fd ? text.substr(fd.index, fd.len) : "", fechaSrc: fd ? fd.src : "", fecha: date,
    comercio: com, comercioTxt: cc ? text.substr(cc.index, cc.len) : "", comercioSrc: cc ? cc.src : ""
  };
}

/* Things a human should look at: "sin-concepto", "sin-fecha", "sin-comercio", "mixto". */
function warnings(ex: Example[], mixed: boolean) {
  var a: Warning[] = [];
  if (ex.every(function (e) { return !e.conceptoTxt; })) a.push("sin-concepto");
  if (ex.every(function (e) { return !e.fecha; })) a.push("sin-fecha");
  if (ex.every(function (e) { return !e.comercio; })) a.push("sin-comercio");
  if (mixed) a.push("mixto");
  (["fec", "con"] as const).forEach(function (t) {
    if (ex.some(function (e) { return e.alt.some(function (x) { return x.tipo === t && x.dif; }); })) a.push(`alt-${t}`);
  });
  return a;
}

/* Templates of the rows' observations, most frequent first.
   "marcas": per token (list), "con" if it decides the concept, "fec" if the date comes from it, "com" the merchant (based on the first example). */
export function buildTemplates(rows: TemplateRow[], opts?: DrainOptions): Template[] {
  var d = drain(opts);
  rows.forEach(function (r, i) { d.add(tokenize(r.obs || r.desc!), i); });
  return d.clusters().map(function (c): Template {
    var cr = 0, db = 0, byConcept: Record<string, number> = {};
    var byOper: Record<Oper, Record<string, number>> = { DB: {}, CR: {} };
    var top = function (m: Record<string, number>) { return Object.keys(m).sort(function (a, b) { return m[a] - m[b]; }).pop() as BaseConcept | undefined; };
    c.ids.forEach(function (i) {
      cr += rows[i].credit || 0; db += rows[i].debit || 0;
      /* Always the rule-based concept, even if a chosen one has been applied. */
      var k = (rows[i].autoConcept || rows[i].concept || "Otro").replace(TRANSIT, ""), o: Oper = rows[i].debit != null ? "DB" : "CR";
      byConcept[k] = (byConcept[k] || 0) + 1;
      byOper[o][k] = (byOper[o][k] || 0) + 1;
    });
    /* Template concept = the most frequent among its rows, without the Tránsito prefix. */
    var concepts = Object.keys(byConcept).sort(function (a, b) { return byConcept[b] - byConcept[a]; });
    var allExamples = c.ids.map(function (i) { return extract(rows[i]); }), first = allExamples[0];
    var text = first.texto, toks = tokensPos(text), marks = c.tpl.map(function (): Mark[] { return []; });
    /* A collapsed template has fewer tokens than the row: each row token goes to one slot of the template. */
    var slot = align(c.tpl, c.multi, toks.map(function (k) { return k.t; }));
    first.spans.forEach(function (sp) {
      tokensIn(toks, sp.s, sp.e - sp.s).forEach(function (i) {
        var q = slot ? slot[i] : i;
        if (marks[q] && marks[q].indexOf(sp.c) < 0) marks[q].push(sp.c);
      });
    });
    return {
      key: c.tpl.join(" "), tokens: c.tpl, multi: c.multi, marcas: marks, n: c.ids.length, cr: cr, db: db,
      concept: concepts[0] as BaseConcept, ids: c.ids,
      /* Rule-based concept per direction ("" if the template has no rows in that direction). */
      auto: { DB: top(byOper.DB) || "", CR: top(byOper.CR) || "" },
      fechaSrc: first.fechaSrc, comercioSrc: first.comercioSrc,
      sample: text,
      ejemplos: allExamples.slice(0, 5),
      warnings: warnings(allExamples, concepts.length > 1)
    };
  }).sort(function (a, b) { return b.n - a.n; });
}

/* Similarity of two templates (token lists): fraction of equal positions, counting
   "<*>" with "<*>". 0 if they do not have the same number of tokens. */
export function similarity(a: string[], b: string[]) {
  if (a.length !== b.length || !a.length) return 0;
  var same = 0;
  for (var i = 0; i < a.length; i++) if (a[i] === b[i]) same++;
  return same / a.length;
}

/* Matches a token list against a template pattern: a fixed token matches only itself, a "<*>"
   matches any single token and a multi "<*>" one or more. Returns, per token, the pattern index
   it goes to, or null if there is no match. Prefers each "<*>" to take as few tokens as possible. */
export function align(tpl: string[], multi: boolean[], toks: string[]) {
  var n = tpl.length, m = toks.length, memo: Record<number, number[] | null> = {};
  function walk(i: number, j: number): number[] | null {
    if (i === n) return j === m ? [] : null;
    var key = i * (m + 1) + j;
    if (key in memo) return memo[key];
    var r: number[] | null = null;
    if (tpl[i] !== WILD) {
      if (j < m && toks[j] === tpl[i]) { var rest = walk(i + 1, j + 1); if (rest) r = [i].concat(rest); }
    } else {
      for (var k = 1; j + k <= m && !r; k++) {
        var rest2 = walk(i + 1, j + k);
        if (rest2) { r = []; for (var q = 0; q < k; q++) r.push(i); r = r.concat(rest2); }
        if (!multi[i]) break;
      }
    }
    return memo[key] = r;
  }
  return walk(0, 0);
}

/* Does the pattern of "a" cover the template "tpl"? Only if "a" has at least half of its tokens fixed. */
function covers(a: Cluster, tpl: string[]) {
  var fixed = a.tpl.filter(function (t) { return t !== WILD; }).length;
  return fixed * 2 >= a.tpl.length && !!align(a.tpl, a.multi, tpl);
}
