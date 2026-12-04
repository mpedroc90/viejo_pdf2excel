/* Reads the PDF with pdf.js: rebuilds the six statement columns
   from coordinates and groups the lines into operations. */
import * as pdfjs from "pdfjs-dist/build/pdf.min.js";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.js?url";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { buildStatement } from "../domain/statement.ts";
import type { Meta, RawTx, Statement } from "../types.ts";

/* The six statement columns: date, reference, observations, operation, amount and balance. */
type Column = "F" | "R" | "O" | "P" | "I" | "S";
type Positions = Record<Column, number>;
/* A printed fragment: position, width and text. */
interface Item { x: number; y: number; w: number; s: string; }
/* One printed line split into columns; _raw = all of it. */
type Line = Record<Column, string> & { _raw: string };

// The package is CommonJS: depending on the loader its exports sit on "default" or on the namespace.
var pdfjsLib = pdfjs.default || pdfjs;
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

var DEFAULT_COLS: Positions = { F: 51.7, R: 117.2, O: 188.5, P: 419.9, I: 467.3, S: 537.9 };
var HEADER_COLS: Record<string, Column> = { "Fec.Contable": "F", "Ref.Origin": "R", "Observaciones": "O", "Oper": "P", "Importe": "I", "Saldo": "S" };

function bounds(h: Positions) {
  return {
    fr: (h.F + h.R) / 2,
    ro: h.O - 3,
    op: h.P - 6,
    pi: h.P + (h.I - h.P) * 0.5,
    is: h.S - 30
  };
}

function cellOf(x: number, b: ReturnType<typeof bounds>): Column {
  if (x < b.fr) return "F";
  if (x < b.ro) return "R";
  if (x < b.op) return "O";
  if (x < b.pi) return "P";
  if (x < b.is) return "I";
  return "S";
}

function pageLines(items: Item[], b: ReturnType<typeof bounds>): Line[] {
  var buckets: Record<number, Item[]> = {};
  items.forEach(function (it) {
    var key = Math.round(it.y * 2) / 2;
    (buckets[key] = buckets[key] || []).push(it);
  });
  var keys = Object.keys(buckets).map(Number).sort(function (a, c) { return c - a; });
  return keys.map(function (k) {
    var line = buckets[k].sort(function (a, c) { return a.x - c.x; });
    var cells = { F: "", R: "", O: "", P: "", I: "", S: "" } as Line;
    var lastEnd: Partial<Positions> = {}, lastCol: Column | null = null;
    line.forEach(function (it) {
      var col = cellOf(it.x, b);
      if (cells[col] && lastCol === col && it.x - lastEnd[col]! > 1) cells[col] += " ";
      cells[col] += it.s;
      lastEnd[col] = it.x + it.w;
      lastCol = col;
    });
    (Object.keys(cells) as Column[]).forEach(function (c) { cells[c] = cells[c].replace(/\s+/g, " ").trim(); });
    cells._raw = line.map(function (i) { return i.s; }).join(" ");
    return cells;
  });
}

export function openPdf(buf: ArrayBuffer) {
  // isEvalSupported: false blocks CVE-2024-4367 (a crafted PDF running JavaScript) in pdf.js 3.11.
  return pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
}

export function parseDoc(pdf: PDFDocumentProxy, onProgress: (page: number, pages: number) => void): Promise<Statement> {
  var meta: Meta = { account: "", period: "", pages: pdf.numPages };
  var txs: RawTx[] = [], cur: RawTx | null = null;
  var chain = Promise.resolve();

  for (var p = 1; p <= pdf.numPages; p++) {
    (function (pageNo: number) {
      chain = chain.then(function () {
        onProgress(pageNo, pdf.numPages);
        return pdf.getPage(pageNo).then(function (page) {
          return page.getTextContent();
        }).then(function (tc) {
          /* Without marked content enabled, every item is a text item. */
          var items = (tc.items as TextItem[]).filter(function (i) { return i.str && i.str.trim(); })
            .map(function (i) {
              return { x: i.transform[4], y: i.transform[5], w: i.width || 0, s: i.str.trim() };
            });
          if (!items.length) return;

          if (!meta.account || !meta.period) {
            var flat = items.map(function (i) { return i.s; }).join(" ");
            var mc0 = flat.match(/Cuenta:\s*([\d\s]{8,})/);
            if (mc0 && !meta.account) meta.account = mc0[1].replace(/\s/g, "");
            var mp0 = flat.match(/(\d{2}\/\d{2}\/\d{4})\s*hasta\s*(\d{2}\/\d{2}\/\d{4})/);
            if (mp0 && !meta.period) meta.period = mp0[1] + " – " + mp0[2];
          }

          var h = {} as Positions, found = 0;
          items.forEach(function (i) {
            var m = HEADER_COLS[i.s];
            if (m && h[m] === undefined) { h[m] = i.x; found++; }
          });
          if (found < 6) h = DEFAULT_COLS;
          var b = bounds(h);

          pageLines(items, b).forEach(function (L) {
            var raw = L._raw;
            if (/bancaremota\.bpa\.cu|Banca Remota|Fec\.Contable/.test(raw)) return;
            if (/CCuueennttaa|EEssttaaddoo/.test(raw)) return;
            var mc = raw.match(/Cuenta:\s*(\d[\d\s]*)/);
            if (mc) { meta.account = mc[1].replace(/\s/g, ""); return; }
            var mp = raw.match(/(\d{2}\/\d{2}\/\d{4})\s*hasta\s*(\d{2}\/\d{2}\/\d{4})/);
            if (mp) { meta.period = mp[1] + " – " + mp[2]; return; }
            if (/^Periodo:?$/i.test(raw.trim())) return;
            if (!L.F && !L.R && !L.O && !L.P && !L.I && !L.S) return;

            var isStart = /^(CR|DB)$/.test(L.P) || /Saldo\s*Inicial/i.test(L.O);
            if (isStart) {
              cur = { page: pageNo, date: L.F, ref: [L.R], obs: [L.O], oper: L.P, amount: [L.I], balance: [L.S] };
              txs.push(cur);
            } else if (cur) {
              cur.ref.push(L.R); cur.obs.push(L.O); cur.amount.push(L.I); cur.balance.push(L.S);
            }
          });
        });
      });
    })(p);
  }

  return chain.then(function () { return buildStatement(txs, meta); });
}
