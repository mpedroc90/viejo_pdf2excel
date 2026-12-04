/* Entry point: connects the page to the parser, the Excel writer and the UI. */
import { openPdf, parseDoc } from "../src/pdf/parser.ts";
import { buildWorkbook, fileName } from "../src/excel/workbook.ts";
import { applyAliases, saveChoice, unmatchedMerchants } from "../src/domain/aliases.ts";
import { LocalStorageRepository } from "../src/storage/localStorage.ts";
import { update } from "../src/storage/repository.ts";
import { render, renderStart, showTab, setStatus, setError } from "./ui/render.js";
import { askAliases } from "./ui/aliasDialog.js";

var $ = function (id) { return document.getElementById(id); };
var state = { data: null };
/* The only place that picks where user data is kept. */
var repo = new LocalStorageRepository();

function show(data) {
  state.data = data;
  return render(data, repo);
}

function handleFile(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    setError("Ese archivo no es un PDF."); return;
  }
  setError("");
  setStatus("Leyendo " + file.name + "…");
  $("dl").disabled = true;
  file.arrayBuffer().then(openPdf).then(function (pdf) {
    return parseDoc(pdf, function (p, n) { setStatus("Procesando página " + p + " de " + n + "…"); });
  }).then(function (data) {
    setStatus("");
    return resolveAliases(data).then(function (user) {
      return show(applyAliases(data, user));
    });
  }).catch(function (e) {
    setStatus("");
    setError("No se pudo procesar el PDF: " + (e && e.message ? e.message : e));
  });
}

/* Asks about unknown merchants and saves the answer. Returns the user data to apply. */
function resolveAliases(data) {
  return repo.load().then(function (user) {
    var pending = unmatchedMerchants(data, user);
    if (!pending.length) return user;
    return askAliases(pending).then(function (codes) {
      if (codes === undefined) return user;
      return update(repo, function (now) { return saveChoice(now, pending, codes); });
    });
  });
}

function saveBlob(blob, name) {
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
}

function download() {
  if (!state.data) return;
  var data = state.data;
  $("dl").disabled = true;
  var prev = $("dl").textContent;
  $("dl").textContent = "Generando…";
  buildWorkbook(data).xlsx.writeBuffer().then(function (buf) {
    var name = fileName(data.meta);
    saveBlob(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name);
  }).catch(function (e) {
    setError("No se pudo generar el Excel: " + (e && e.message ? e.message : e));
  }).then(function () {
    $("dl").textContent = prev;
    $("dl").disabled = false;
  });
}

var drop = $("drop");
["dragenter", "dragover"].forEach(function (ev) {
  drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
});
["dragleave", "drop"].forEach(function (ev) {
  drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
});
drop.addEventListener("drop", function (e) {
  if (e.dataTransfer && e.dataTransfer.files) handleFile(e.dataTransfer.files[0]);
});
$("file").addEventListener("change", function (e) { handleFile(e.target.files[0]); });
$("dl").addEventListener("click", download);
$("tab-summary").addEventListener("click", function () { showTab("summary"); });
$("tab-templates").addEventListener("click", function () { showTab("templates"); });
$("reset").addEventListener("click", function () {
  $("file").value = "";
  setError("");
  state.data = null;
  renderStart(repo);
  window.scrollTo({ top: 0, behavior: "smooth" });
});

renderStart(repo);
