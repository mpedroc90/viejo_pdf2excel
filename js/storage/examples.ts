/* Examples of each template (localStorage), to show it when the app opens with no PDF:
   template key -> { ejemplos, marcas, fechaSrc, comercioSrc }. Only a few are saved. */
import type { Template } from "../types.ts";

export type SavedExamples = Pick<Template, "ejemplos" | "marcas" | "fechaSrc" | "comercioSrc">;

var LS = "pdf2excel.ejemplos", MAX = 2;

export function readExamples(): Record<string, SavedExamples> {
  try {
    var v = JSON.parse(localStorage.getItem(LS)!);
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch (e) { return {}; }
}

/* ps: templates of the PDF just read. Those not in this PDF keep what was saved. */
export function saveExamples(templates: (SavedExamples & Pick<Template, "key">)[]) {
  var g = readExamples();
  templates.forEach(function (p) {
    g[p.key] = { ejemplos: p.ejemplos.slice(0, MAX), marcas: p.marcas, fechaSrc: p.fechaSrc, comercioSrc: p.comercioSrc };
  });
  try { localStorage.setItem(LS, JSON.stringify(g)); } catch (e) {}
}

/* Removes the saved examples of a template (they are now saved under the new key). */
export function removeExamples(key: string) {
  var g = readExamples();
  if (!g[key]) return;
  delete g[key];
  try { localStorage.setItem(LS, JSON.stringify(g)); } catch (e) {}
}
