/* Templates tab: one card per template to review by eye. */
import { fmt, stripAccents } from "../../src/util.ts";
import { DATE_FORMATS } from "../../src/domain/classify.ts";
import { CONCEPT_ORDER } from "../../src/config.ts";
import { setReview, setConcept } from "../../src/domain/marks.ts";
import { update } from "../../src/storage/repository.ts";

var $ = function (id) { return document.getElementById(id); };
function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

var WARNINGS = {
  "sin-concepto": "Sin concepto (queda «Otro»)",
  "sin-fecha": "Sin fecha en la descripción",
  "sin-comercio": "Sin comercio",
  "mixto": "Filas con conceptos distintos",
  "alt-fec": "Hay otra fecha distinta en el texto",
  "alt-con": "Casan otros conceptos distintos",
  "nueva": "Plantilla nueva (no está en las guardadas)",
  "heredada": "Recibió la marca de una plantilla guardada parecida",
  "conflicto-herencia": "Heredó marcas o conceptos distintos de plantillas guardadas: revísala"
};
var FILTERS = [
  ["all", "Todas"], ["pending", "Pendientes"], ["warnings", "Con avisos"], ["mal", "Marcadas para corregir"], ["ok", "Correctas"]
];
var state = { templates: [], total: 1, rev: {}, over: {}, repo: null, onChange: null, filter: "pending", q: "", concept: "", warning: "", open: {} };

/* Text with the extracted spans highlighted. */
function highlight(text, spans) {
  var marks = [];
  for (var i = 0; i < text.length; i++) marks.push([]);
  spans.forEach(function (sp) { for (var i = sp.s; i < sp.e && i < text.length; i++) marks[i].push(sp.c); });
  var out = "", i = 0;
  while (i < text.length) {
    var j = i, k = marks[i].join(" ");
    while (j < text.length && marks[j].join(" ") === k) j++;
    var seg = esc(text.slice(i, j));
    out += k ? '<mark class="' + marks[i].map(function (c) { return "m-" + c; }).join(" ") + '">' + seg + "</mark>" : seg;
    i = j;
  }
  return out;
}

function templateHtml(p) {
  return p.tokens.map(function (t, i) {
    var m = p.marcas[i];
    return m.length ? '<mark class="' + m.map(function (c) { return "m-" + c; }).join(" ") + '">' + esc(t) + "</mark>" : esc(t);
  }).join(" ");
}

function fieldHtml(name, cls, value, source) {
  return '<div class="field"><div class="field-name"><mark class="m-' + cls + '">' + name + "</mark></div><div class=\"field-value\">" +
    (value ? esc(value) : '<span class="missing">no se encontró</span>') + "</div>" +
    (source ? '<div class="detail">' + source + "</div>" : "") + "</div>";
}

function exampleHtml(e) {
  var transit = e.fecha && e.fechaFila && e.fecha.slice(-7) !== e.fechaFila.slice(-7) && e.fecha.length > 7;
  return '<li><div class="text">' + highlight(e.texto, e.spans) + "</div>" +
    '<div class="fields">' +
    fieldHtml("Concepto", "con", e.concepto, e.conceptoTxt ? "por «" + esc(e.conceptoTxt) + "»" : "") +
    fieldHtml("Fecha", "fec", e.fecha, e.fechaTxt ? "de «" + esc(e.fechaTxt) + "»" + (e.fechaFila ? " · fila: " + esc(e.fechaFila) : "") + (transit ? " · tránsito" : "") : "") +
    fieldHtml("Comercio", "com", e.comercio, e.comercioSrc ? esc(e.comercioSrc) : "") +
    "</div>" + alternativesHtml(e) + "</li>";
}

var TYPES = { fec: "Fecha", con: "Concepto" };
function alternativesHtml(e) {
  if (!e.alt.length) return "";
  return '<ul class="alts">' + e.alt.map(function (a) {
    var f = a.src && DATE_FORMATS[a.src] ? DATE_FORMATS[a.src] : a.src;
    return '<li><mark class="m-alt-' + a.tipo + '">' + TYPES[a.tipo] + " alterno</mark> «" + esc(a.texto) + "»" +
      (a.valor ? " → <b>" + esc(a.valor) + "</b>" : "") +
      (a.tipo === "fec" && a.valor && !a.dif ? " (misma fecha)" : "") +
      (f ? ' <span class="detail">' + esc(f) + "</span>" : "") +
      (a.nota ? ' <span class="detail">· ' + esc(a.nota) + "</span>" : "") +
      (a.dif ? ' <span class="differs">distinto del usado</span>' : "") + "</li>";
  }).join("") + "</ul>";
}

var DIRECTIONS = [["DB", "Débito"], ["CR", "Crédito"]];

/* Concept used for a direction: the chosen one (only if the template is "Correcta") or the rule-based one. */
function effectiveConcept(p, oper) {
  var e = state.rev[p.key] === "ok" && state.over[p.key];
  return (e && e[oper]) || p.auto[oper];
}
function conceptsOf(p) {
  var c = [];
  DIRECTIONS.forEach(function (s) {
    var k = effectiveConcept(p, s[0]);
    if (k && c.indexOf(k) < 0) c.push(k);
  });
  return c;
}

/* Two templates overlap if one same text could fit both: same length and,
   at each position, equal or "<*>" in one of them. Computed once per load. */
function compatible(a, b) {
  if (a.tokens.length !== b.tokens.length) return false;
  return a.tokens.every(function (t, i) { return t === "<*>" || b.tokens[i] === "<*>" || t === b.tokens[i]; });
}
function findClashes() {
  state.templates.forEach(function (p) { p.clashes = []; });
  state.templates.forEach(function (p, i) {
    for (var j = i + 1; j < state.templates.length; j++) {
      if (compatible(p, state.templates[j])) { p.clashes.push(j); state.templates[j].clashes.push(i); }
    }
  });
}

/* Conflict warnings: templates compatible with this one that give another concept in the same direction. */
function conflictsHtml(p) {
  var out = [];
  p.clashes.forEach(function (j) {
    var q = state.templates[j];
    DIRECTIONS.forEach(function (s) {
      var o = s[0], a = effectiveConcept(p, o), b = effectiveConcept(q, o);
      if (p.auto[o] && q.auto[o] && a !== b) {
        out.push('<span class="warning">En conflicto con la plantilla «' + esc(q.key.split(" ").slice(0, 8).join(" ")) +
          "…» (" + s[1] + ": " + esc(a) + " ≠ " + esc(b) + ")</span>");
      }
    });
  });
  return out.join("");
}

/* One selector per direction that has rows. Choosing the rule-based concept removes the choice. */
function selectorsHtml(p) {
  var status = state.rev[p.key], e = state.over[p.key] || {};
  /* Saved only (no PDF yet): no rules to compare with, the chosen one is shown. */
  if (p.savedOnly) {
    var shown = DIRECTIONS.filter(function (s) { return p.auto[s[0]]; });
    return '<div class="choose">' + (shown.length ? shown.map(function (s) {
      return "<b>" + (shown.length > 1 ? s[1] + ": " : "") + esc(p.auto[s[0]]) + "</b>";
    }).join(" · ") : '<span class="detail">sin concepto elegido</span>') + "</div>";
  }
  /* Accepted: the concept is fixed, shown as a label. To change it, remove the mark. */
  if (status === "ok") {
    var shown = DIRECTIONS.filter(function (s) { return p.auto[s[0]]; });
    return '<div class="choose">' + shown.map(function (s) {
      return "<b>" + (shown.length > 1 ? s[1] + ": " : "") + esc(effectiveConcept(p, s[0])) + "</b>";
    }).join(" · ") + "</div>";
  }
  return '<div class="choose">' + DIRECTIONS.filter(function (s) { return p.auto[s[0]]; }).map(function (s) {
    var o = s[0], act = e[o] || p.auto[o], list = CONCEPT_ORDER.indexOf(act) < 0 ? CONCEPT_ORDER.concat(act) : CONCEPT_ORDER;
    return '<label>' + s[1] + ' <select data-oper="' + o + '">' + list.map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === act ? " selected" : "") + ">" + esc(k) + (k === p.auto[o] ? " (reglas)" : "") + "</option>";
    }).join("") + "</select></label>" +
      (e[o] && status !== "ok" ? ' <span class="detail">se aplica al marcar «Correcta»</span>' : "");
  }).join("") + "</div>";
}

function card(p, idx) {
  var status = state.rev[p.key] || "";
  var warnings = p.warnings.map(function (a) { return '<span class="warning">' + esc(WARNINGS[a]) + "</span>"; }).join("") + conflictsHtml(p);
  var dateFormat = p.fechaSrc ? DATE_FORMATS[p.fechaSrc] || p.fechaSrc : "";
  return '<details class="card ' + status + '" data-index="' + idx + '"' + (state.open[p.key] ? " open" : "") + ">" +
    '<summary><span class="state" aria-hidden="true">' + (status === "ok" ? "✓" : status === "mal" ? "!" : "") + "</span>" +
    '<span class="tp"><code>' + templateHtml(p) + "</code></span>" +
    '<span class="card-info">' + selectorsHtml(p) + " · " + (p.savedOnly ? "sin PDF cargado" : p.n + " op. (" + (p.n * 100 / state.total).toFixed(1) + "%)") + "</span>" +
    (warnings ? '<span class="warnings">' + warnings + "</span>" : "") +
    '<span class="quick">' +
    (status !== "ok" ? '<button class="btn" data-review="ok">✓ Aceptar</button>' : "") +
    (status !== "mal" ? '<button class="btn ghost" data-review="mal">! Corregir</button>' : "") +
    (status ? '<button class="btn ghost" data-review="">Quitar marca</button>' : "") + "</span></summary>" +
    '<div class="card-body">' +
    '<div class="totals">Crédito <b class="cr">' + fmt(p.cr) + '</b> · Débito <b class="db">' + fmt(p.db) + "</b>" +
    (dateFormat ? " · Formato de fecha: <code>" + esc(dateFormat) + "</code>" : "") + "</div>" +
    (p.savedOnly ? '<p class="detail">Plantilla guardada de una sesión anterior' + (p.ejemplos.length ? "; se muestran los ejemplos guardados." : ". Carga un PDF para ver ejemplos.") + "</p>" +
        (p.ejemplos.length ? "<ol class=\"examples\">" + p.ejemplos.map(exampleHtml).join("") + "</ol>" : "")
      : "<h4>Ejemplos (" + p.ejemplos.length + " de " + p.n + ")</h4><ol class=\"examples\">" + p.ejemplos.map(exampleHtml).join("") + "</ol>") +
    '<div class="review"><button class="btn ' + (status === "ok" ? "" : "ghost") + '" data-review="ok">✓ Correcta</button>' +
    '<button class="btn ' + (status === "mal" ? "" : "ghost") + '" data-review="mal">! Corregir</button>' +
    (status ? '<button class="btn ghost" data-review="">Quitar marca</button>' : "") + "</div></div></details>";
}

/* Text searched: template, concept and the examples with what was extracted from them. */
function haystack(p) {
  if (p.haystack) return p.haystack;
  return p.haystack = stripAccents([p.key, p.auto.DB, p.auto.CR].concat(p.ejemplos.map(function (e) {
    return [e.texto, e.concepto, e.fecha, e.comercio].join(" ");
  })).join(" ")).toLowerCase();
}

function visible(p) {
  var status = state.rev[p.key] || "";
  if (state.q && state.q.split(/\s+/).some(function (w) { return haystack(p).indexOf(w) < 0; })) return false;
  if (state.concept && conceptsOf(p).indexOf(state.concept) < 0) return false;
  if (state.warning && (state.warning === "none" ? p.warnings.length : p.warnings.indexOf(state.warning) < 0)) return false;
  switch (state.filter) {
    case "pending": return !status;
    case "warnings": return p.warnings.length > 0;
    case "mal": return status === "mal";
    case "ok": return status === "ok";
    default: return true;
  }
}

/* Concept and warning options with how many templates each has. */
function fillSelects() {
  var conceptCounts = {}, warnCounts = {}, noWarnings = 0;
  state.templates.forEach(function (p) {
    conceptsOf(p).forEach(function (k) { conceptCounts[k] = (conceptCounts[k] || 0) + 1; });
    if (!p.warnings.length) noWarnings++;
    p.warnings.forEach(function (a) { warnCounts[a] = (warnCounts[a] || 0) + 1; });
  });
  if (!conceptCounts[state.concept]) state.concept = "";
  if (state.warning !== "none" && !warnCounts[state.warning]) state.warning = "";
  var opt = function (v, t, sel) { return '<option value="' + esc(v) + '"' + (sel ? " selected" : "") + ">" + esc(t) + "</option>"; };
  $("tpl-concept").innerHTML = opt("", "Todos los conceptos", !state.concept) + Object.keys(conceptCounts).sort().map(function (k) {
    return opt(k, k + " (" + conceptCounts[k] + ")", state.concept === k);
  }).join("");
  $("tpl-warning").innerHTML = opt("", "Todos los avisos", !state.warning) + opt("none", "Sin avisos (" + noWarnings + ")", state.warning === "none") +
    Object.keys(WARNINGS).filter(function (a) { return warnCounts[a]; }).map(function (a) {
      return opt(a, WARNINGS[a] + " (" + warnCounts[a] + ")", state.warning === a);
    }).join("");
}

function paint() {
  var reviewed = state.templates.filter(function (p) { return state.rev[p.key]; }).length;
  var flagged = state.templates.filter(function (p) { return state.rev[p.key] === "mal"; }).length;
  $("tpl-chips").innerHTML = FILTERS.map(function (f) {
    return '<button class="chip" data-filter="' + f[0] + '" aria-pressed="' + (state.filter === f[0]) + '">' + f[1] + "</button>";
  }).join("");
  var vis = state.templates.filter(visible).length;
  $("tpl-prog").textContent = "Revisadas " + reviewed + " de " + state.templates.length + (flagged ? " · " + flagged + " por corregir" : "") +
    " · mostrando " + vis;
  var list = state.templates.map(function (p, i) { return visible(p) ? card(p, i) : ""; }).join("");
  $("tpl-list").innerHTML = list || '<p class="empty">No hay plantillas con este filtro o búsqueda.</p>';
}

/* A review or concept changed: recalculate rows and summary, and repaint the list. */
function changed(user) {
  if (state.onChange) state.onChange(user);
  fillSelects();
  paint();
}

function bindEvents() {
  $("tpl-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-filter]");
    if (b) { state.filter = b.dataset.filter; paint(); }
  });
  $("tpl-concept").addEventListener("change", function (e) { state.concept = e.target.value; paint(); });
  $("tpl-warning").addEventListener("change", function (e) { state.warning = e.target.value; paint(); });
  $("tpl-q").addEventListener("input", function (e) {
    state.q = stripAccents(e.target.value).toLowerCase().trim();
    paint();
  });
  var list = $("tpl-list");
  list.addEventListener("toggle", function (e) {
    var d = e.target, p = d.dataset && state.templates[+d.dataset.index];
    if (!p) return;
    state.open[p.key] = d.open;
    /* Only one open at a time: the one under review. */
    if (d.open) list.querySelectorAll("details.card[open]").forEach(function (o) { if (o !== d) o.open = false; });
  }, true);
  list.addEventListener("click", function (e) {
    var b = e.target.closest("[data-review]");
    if (!b) return;
    e.preventDefault(); /* the button in the summary must not open/close the card */
    var p = state.templates[+b.closest("details").dataset.index];
    state.open[p.key] = false;
    update(state.repo, function (d) { return setReview(d, p.key, b.dataset.review); }).then(function (user) {
      state.rev = user.reviews;
      changed(user);
    });
  });
  list.addEventListener("change", function (e) {
    var s = e.target.closest("select[data-oper]");
    if (!s) return;
    var p = state.templates[+s.closest("details").dataset.index];
    var oper = s.dataset.oper, concept = s.value === p.auto[oper] ? "" : s.value;
    update(state.repo, function (d) { return setConcept(d, p.key, oper, concept); }).then(function (user) {
      state.over = user.concepts;
      changed(user);
    });
  });
}

var bound = false;
/* onChange receives the user data after each review or concept change. */
export function renderTemplates(data, templates, repo, user, onChange) {
  state.templates = templates;
  findClashes();
  state.repo = repo;
  state.onChange = onChange;
  state.over = user.concepts;
  state.total = data.rows.length || 1;
  state.rev = user.reviews;
  state.open = {};
  if (!bound) { bindEvents(); bound = true; }

  $("tpl-note").textContent = data.rows.length
    ? state.templates.length + " plantilla(s) en " + data.rows.length + " operaciones (algoritmo Drain sobre el texto de Observaciones; <*> = parte variable). Abre cada una, revisa los ejemplos y márcala."
    : state.templates.length + " plantilla(s) guardada(s) de sesiones anteriores. Carga un PDF para ver ejemplos y operaciones.";
  var fmts = {};
  state.templates.forEach(function (p) { if (p.fechaSrc) fmts[p.fechaSrc] = (fmts[p.fechaSrc] || 0) + 1; });
  var fk = Object.keys(fmts).sort(function (a, b) { return fmts[b] - fmts[a]; });
  $("tpl-dates").innerHTML = fk.length
    ? "Formatos de fecha en la descripción: " + fk.map(function (k) {
        return "<code>" + esc(DATE_FORMATS[k] || k) + "</code> (" + fmts[k] + ")";
      }).join(" · ")
    : "Ninguna descripción trae fecha.";
  fillSelects();
  paint();
}
