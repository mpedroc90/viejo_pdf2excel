/* Modal to link unknown PDF merchants to a known one. */
import { MERCHANTS, merchantLabel } from "../../src/config.ts";

/* Shows the modal. Resolves with the code chosen for each pending name, with null if closed
   without saving (ignore all), or with undefined if the modal cannot be shown. */
export function askAliases(pending) {
  var dlg = document.getElementById("alias-dlg");
  if (!dlg || typeof dlg.showModal !== "function") return Promise.resolve();
  var list = document.getElementById("alias-list");
  var skip = document.getElementById("alias-skip");
  list.textContent = "";
  var selects = pending.map(function (p) {
    var row = document.createElement("label");
    row.className = "alias-row";
    var nameEl = document.createElement("div");
    nameEl.className = "name";
    nameEl.textContent = p.name;
    var sm = document.createElement("small");
    sm.textContent = p.n + (p.n === 1 ? " op." : " ops.");
    nameEl.appendChild(sm);
    var sel = document.createElement("select");
    var o0 = document.createElement("option");
    o0.value = "";
    o0.textContent = "Ignorar — no volver a preguntar";
    sel.appendChild(o0);
    Object.keys(MERCHANTS).forEach(function (k) {
      var o = document.createElement("option");
      o.value = k;
      o.textContent = merchantLabel(k);
      sel.appendChild(o);
    });
    row.appendChild(nameEl);
    row.appendChild(sel);
    list.appendChild(row);
    return sel;
  });

  return new Promise(function (resolve) {
    function onClose() {
      dlg.removeEventListener("close", onClose);
      skip.onclick = null;
      var save = dlg.returnValue === "ok";
      resolve(save ? selects.map(function (s) { return s.value; }) : null);
    }
    skip.onclick = function () { dlg.close("skip"); };
    dlg.addEventListener("close", onClose);
    dlg.returnValue = "";
    dlg.showModal();
  });
}
