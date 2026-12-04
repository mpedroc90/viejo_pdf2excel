/* Renders the statement on the page: metadata, tiles and balance check. */
import { fmt } from "../../src/util.ts";
import { summarize } from "../../src/domain/summary.ts";
import { buildTemplates } from "../../src/domain/drain.ts";
import { applyConcepts } from "../../src/domain/concepts.ts";
import { saveExamples } from "../../src/domain/marks.ts";
import { inheritTemplates, withWarnings } from "../../src/domain/inheritance.ts";
import { update } from "../../src/storage/repository.ts";
import { renderTemplates } from "./templates.js";
import { bars, balanceLine } from "./charts.js";

var $ = function (id) { return document.getElementById(id); };

function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

function table(items, tot, title) {
  return '<table class="sum"><thead><tr><th>' + title + '</th><th>Op.</th><th>Crédito</th><th>Débito</th><th>Neto</th></tr></thead><tbody>' +
    items.map(function (g) {
      return "<tr><td>" + esc(g.k) + "</td><td>" + g.n + '</td><td class="cr">' + fmt(g.cr) + '</td><td class="db">' + fmt(g.db) +
        "</td><td>" + fmt(g.net) + "</td></tr>";
    }).join("") +
    '</tbody><tfoot><tr><td>Total</td><td>' + tot.n + "</td><td>" + fmt(tot.cr) + "</td><td>" + fmt(tot.db) + "</td><td>" + fmt(tot.cr - tot.db) +
    "</td></tr></tfoot></table>";
}

export function showTab(name) {
  ["summary", "templates"].forEach(function (t) {
    $("panel-" + t).hidden = t !== name;
    $("tab-" + t).setAttribute("aria-selected", String(t === name));
  });
}

/* Templates with a saved mark or concept, with no PDF: only their pattern is known. */
function savedTemplates(user) {
  var rev = user.reviews, con = user.concepts, examples = user.examples, seen = {};
  return Object.keys(rev).concat(Object.keys(con)).filter(function (k) {
    return !seen[k] && (seen[k] = true);
  }).map(function (k) {
    var tokens = k.split(" "), c = con[k] || {}, g = examples[k] || {};
    return { key: k, tokens: tokens, marcas: g.marcas || tokens.map(function () { return []; }), n: 0, cr: 0, db: 0,
      concept: c.DB || c.CR || "", ids: [], auto: { DB: c.DB || "", CR: c.CR || "" },
      fechaSrc: g.fechaSrc || "", comercioSrc: g.comercioSrc || "", sample: "", ejemplos: g.ejemplos || [], warnings: [], savedOnly: true };
  });
}

/* Start with no PDF: empty summary and the Templates tab with the saved ones. */
export function renderStart(repo) {
  $("sample-note").hidden = false;
  $("reset").hidden = true;
  ["meta", "tiles", "check", "chart-balance", "chart-concepts", "chart-merchants", "tbl-concepts", "tbl-merchants"].forEach(function (id) { $(id).innerHTML = ""; });
  $("check").className = "check";
  $("dl").disabled = true;
  $("dlhint").textContent = "Carga tu PDF para exportar.";
  return repo.load().then(function (user) {
    renderTemplates({ rows: [] }, savedTemplates(user), repo, user, function () {});
  });
}

export async function render(data, repo) {
  $("sample-note").hidden = true;
  $("reset").hidden = false;

  $("meta").innerHTML =
    (data.meta.account ? "<div>Cuenta <b><span>" + data.meta.account + "</span></b></div>" : "") +
    (data.meta.period ? "<div>Período <b><span>" + data.meta.period + "</span></b></div>" : "") +
    "<div>Páginas <b><span>" + data.meta.pages + "</span></b></div>" +
    "<div>Operaciones <b><span>" + data.rows.length + "</span></b></div>";

  $("tiles").innerHTML = [
    ["Saldo inicial", fmt(data.opening), ""],
    ["Créditos", fmt(data.totalCredit), "cr"],
    ["Débitos", fmt(data.totalDebit), "db"],
    ["Saldo final", fmt(data.closing), ""]
  ].map(function (t) {
    return '<div class="tile"><div class="k">' + t[0] + '</div><div class="v ' + t[2] + '">' + t[1] + "</div></div>";
  }).join("");

  var chk = $("check");
  if (data.mismatches === 0) {
    chk.className = "check ok";
    chk.innerHTML = '<span class="mark">✓</span><span>El saldo calculado coincide con el saldo impreso en las ' +
      data.rows.length + " operaciones. Cierre: " + fmt(data.closing) + " CUP.</span>";
  } else {
    chk.className = "check bad";
    chk.innerHTML = '<span class="mark">!</span><span>' + data.mismatches +
      " fila(s) no cuadran con el saldo impreso en el PDF. Revísalas en la columna <i>Diferencia</i> del Excel antes de usarlo.</span>";
  }

  var found = buildTemplates(data.rows);
  var templates;
  /* Inheritance goes first: it reads the examples saved before this PDF. */
  var user = await update(repo, function (saved) {
    var inherited = inheritTemplates(saved, found);
    templates = withWarnings(found, inherited.warnings);
    return { ...inherited.patch, ...saveExamples({ ...saved, ...inherited.patch }, templates) };
  });
  /* Replaces the rows on the statement itself: the Excel download reads it too. */
  var reapply = function (u) { data.rows = applyConcepts(data.rows, templates, u.reviews, u.concepts); };
  reapply(user);
  paintSummary(data);
  /* If a concept or a review changes in Templates, the summary is recalculated. */
  renderTemplates(data, templates, repo, user, function (u) { reapply(u); paintSummary(data); });

  $("dl").disabled = false;
  $("dlhint").textContent = "";
}

function paintSummary(data) {
  var res = summarize(data);
  var tot = { n: data.rows.length, cr: data.totalCredit, db: data.totalDebit };
  $("chart-balance").innerHTML = balanceLine(data.opening, data.rows);
  $("chart-concepts").innerHTML = bars(res.concepts);
  $("chart-merchants").innerHTML = bars(res.merchants);
  $("tbl-concepts").innerHTML = table(res.concepts, tot, "Concepto");
  $("tbl-merchants").innerHTML = table(res.merchants, tot, "Comercio");
}

export function setStatus(msg) {
  $("status").hidden = !msg;
  if (msg) $("status-text").textContent = msg;
}

export function setError(msg) {
  $("error").hidden = !msg;
  if (msg) $("error").textContent = msg;
}
