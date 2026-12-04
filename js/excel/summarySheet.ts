/* "Resumen" sheet: report by merchant and concept, totals by concept and period reconciliation.
   Figures are formulas over the Movimientos sheet (with precomputed results). */
import type { Workbook } from "exceljs";
import type { Concept, Statement } from "../types.ts";
import type { SheetRows } from "./transactionsSheet.ts";
import { TRANSIT, TRANSIT_CONCEPTS, ALL_CONCEPTS } from "../config.ts";
import { conceptOf } from "../domain/classify.ts";
import { round2 } from "../util.ts";
import { MONEY_N, NAVY, BAND, SOFT, GREY, TR_TEXT, TR_HEAD, TR_SOFT, BOX, solid } from "./styles.ts";

/* Label for account operations that belong to no merchant. */
var NO_MERCHANT = "Sin comercio asociado";

interface Sums { n: number; cr: number; db: number; }
interface Pair extends Sums { com: string; con: Concept; }

/* Quotes a text so it can be used as a literal criterion inside a formula. */
function q(t: string) { return '"' + String(t).replace(/"/g, '""') + '"'; }

function sumRows(col: string, rowNumbers: number[]) {
  return rowNumbers.map(function (r) { return col + r; }).join("+") || "0";
}

/* The Summary group already says "Tránsito": the concept is shown without the prefix. */
function conceptLabel(con: string) {
  return con.indexOf(TRANSIT) === 0 ? con.slice(TRANSIT.length) : con;
}

/* mov: { last, tot } rows of the Movimientos sheet (last data row and totals row). */
export function addSummary(wb: Workbook, data: Statement, sheetRows: SheetRows) {
  var last = sheetRows.last, tot = sheetRows.tot;

  var ws2 = wb.addWorksheet("Resumen", {
    views: [{ state: "frozen", ySplit: 5 }],
    pageSetup: {
      paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 }
    }
  });
  ws2.pageSetup.printTitlesRow = "5:5";
  ws2.headerFooter = { oddFooter: "&LResumen de operaciones&CPagina &P de &N&R&D" };
  ws2.columns = [{ width: 30 }, { width: 26 }, { width: 11 }, { width: 16 }, { width: 16 }, { width: 16 }];

  function banner(rn: number, txt: string, size: number, fg: string, bg: string) {
    ws2.mergeCells(rn, 1, rn, 6);
    var c = ws2.getRow(rn).getCell(1);
    c.value = txt;
    c.font = { name: "Arial", size: size, bold: true, color: { argb: fg } };
    c.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
    if (bg) c.fill = solid(bg);
    return c;
  }

  /* Header row of the Tránsito group (columns B:F merged). */
  function transitHeader(r: number, from: number) {
    ws2.getRow(r).getCell(from).value = "EN TRÁNSITO (fecha de la operación en otro mes)";
  }

  /* Report heading */
  ws2.getRow(1).height = 26;
  banner(1, "RESUMEN DE OPERACIONES POR COMERCIO Y CONCEPTO", 13, "FFFFFFFF", NAVY);
  banner(2, "Cuenta: " + (data.meta.account || "—") + "   ·   Período: " + (data.meta.period || "—"), 10, "FF1F3864", SOFT);
  banner(3, "Importes en CUP   ·   Generado el " + new Date().toLocaleDateString("es-CU") +
    "   ·   " + data.rows.length + " operaciones extraídas de " + data.meta.pages + " página(s) del PDF",
    9, "FF5A6472", SOFT).font = { name: "Arial", size: 9, italic: true, color: { argb: "FF5A6472" } };
  ws2.getRow(4).height = 6;

  var HEAD2 = ["Comercio / Beneficiario", "Concepto", "Nº de op.", "Crédito (CUP)", "Débito (CUP)", "Neto (CUP)"];
  var h2 = ws2.getRow(5);
  h2.height = 30;
  HEAD2.forEach(function (h, i) {
    var c = h2.getCell(i + 1);
    c.value = h;
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = solid(NAVY);
    c.alignment = { horizontal: i < 2 ? "left" : "center", vertical: "middle", wrapText: true, indent: i < 2 ? 1 : 0 };
    c.border = BOX;
  });

  /* --- block 1: by merchant and concept --- */
  /* Aggregated by merchant x concept pair, and in parallel by concept alone. */
  var agg: Record<string, Pair> = {}, order: string[] = [], byConcept: Record<string, Sums> = {};
  data.rows.forEach(function (r) {
    var com = r.merchant || NO_MERCHANT;
    var con = r.concept || conceptOf(r.obs || r.desc);
    var k = com + " » " + con;
    if (!agg[k]) { agg[k] = { com: com, con: con, n: 0, cr: 0, db: 0 }; order.push(k); }
    agg[k].n++; agg[k].cr += r.credit || 0; agg[k].db += r.debit || 0;
    byConcept[con] = byConcept[con] || { n: 0, cr: 0, db: 0 };
    byConcept[con].n++; byConcept[con].cr += r.credit || 0; byConcept[con].db += r.debit || 0;
  });

  /* Every merchant lists every concept, even with no operations (they show as zero). */
  order.map(function (k) { return agg[k].com; })
    .filter(function (com, i, arr) { return arr.indexOf(com) === i; })
    .forEach(function (com) {
      ALL_CONCEPTS.forEach(function (con) {
        var k = com + " » " + con;
        if (!agg[k]) { agg[k] = { com: com, con: con, n: 0, cr: 0, db: 0 }; order.push(k); }
      });
    });

  /* Merchants in alphabetical order, "(no merchant)" last; within each, concepts in fixed order
     (regular ones first, then the Tránsito group). */
  var keys = order.sort(function (ka, kb) {
    var x = agg[ka], y = agg[kb];
    if (x.com !== y.com) {
      if (x.com === NO_MERCHANT) return 1;
      if (y.com === NO_MERCHANT) return -1;
      return x.com.localeCompare(y.com, "es");
    }
    return ALL_CONCEPTS.indexOf(x.con) - ALL_CONCEPTS.indexOf(y.con);
  });

  var D = "Movimientos!$D$3:$D$" + last, K = "Movimientos!$K$3:$K$" + last;
  var CR = "Movimientos!$F$3:$F$" + last, DB = "Movimientos!$E$3:$E$" + last;

  var n = 5, merges: [number, number][] = [], subtotalRows: number[] = [], merchantRows: number[] = [], shadedRows: number[] = [];
  var trHeadRows: number[] = [], trSubRows: number[] = [], trDetRows: number[] = [];
  var blockStart = 0, blockRows: number[] = [], trRows: number[] = [], shade = false;

  /* Closes a merchant: Tránsito subtotal (its group only) and merchant subtotal
     (regular rows + Tránsito subtotal). */
  function closeBlock(com: string) {
    if (!blockRows.length) return;
    var regRows = blockRows.filter(function (r) { return trRows.indexOf(r) === -1; });
    var parts = regRows.slice();
    if (trRows.length) {
      n++;
      var ts = ws2.getRow(n);
      ts.getCell(2).value = "Subtotal Tránsito";
      ["C", "D", "E"].forEach(function (col, i) {
        ts.getCell(3 + i).value = { formula: sumRows(col, trRows) };
      });
      ts.getCell(6).value = { formula: "D" + n + "-E" + n };
      trSubRows.push(n);
      parts.push(n);
    }
    if (parts.length > 1) {
      n++;
      var sr = ws2.getRow(n);
      sr.getCell(2).value = "Subtotal " + com;
      ["C", "D", "E"].forEach(function (col, i) {
        sr.getCell(3 + i).value = { formula: sumRows(col, parts) };
      });
      sr.getCell(6).value = { formula: "D" + n + "-E" + n };
      subtotalRows.push(n);
    }
    merchantRows.push(n);
    if (n > blockStart) merges.push([blockStart, n]);
    blockRows = []; trRows = [];
    shade = !shade;
  }

  keys.forEach(function (k, i) {
    var g = agg[k], prev = i ? agg[keys[i - 1]] : null;
    if (prev && prev.com !== g.com) closeBlock(prev.com);
    var isTr = TRANSIT_CONCEPTS.indexOf(g.con) !== -1;
    n++;
    if (!blockRows.length) blockStart = n;
    if (isTr && !trRows.length) {
      ws2.getRow(n).getCell(1).value = g.com;
      transitHeader(n, 2);
      trHeadRows.push(n);
      n++;
    }
    var row = ws2.getRow(n);
    var critCom = g.com === NO_MERCHANT ? '""' : q(g.com);
    row.getCell(1).value = g.com;
    row.getCell(2).value = conceptLabel(g.con);
    row.getCell(3).value = { formula: "COUNTIFS(" + D + "," + critCom + "," + K + "," + q(g.con) + ")", result: g.n };
    row.getCell(4).value = { formula: "SUMIFS(" + CR + "," + D + "," + critCom + "," + K + "," + q(g.con) + ")", result: round2(g.cr) };
    row.getCell(5).value = { formula: "SUMIFS(" + DB + "," + D + "," + critCom + "," + K + "," + q(g.con) + ")", result: round2(g.db) };
    row.getCell(6).value = { formula: "D" + n + "-E" + n, result: round2(g.cr - g.db) };
    if (shade && !isTr) shadedRows.push(n);
    blockRows.push(n);
    if (isTr) { trRows.push(n); trDetRows.push(n); }
  });
  if (keys.length) closeBlock(agg[keys[keys.length - 1]].com);

  /* GRAND TOTAL: adds up each merchant's subtotal (which includes its Tránsito). */
  function sumMerchants(col: string) { return sumRows(col, merchantRows); }
  n++;
  var rt = n, tr = ws2.getRow(rt);
  ws2.mergeCells(rt, 1, rt, 2);
  tr.getCell(1).value = "TOTAL GENERAL";
  tr.getCell(3).value = { formula: sumMerchants("C"), result: data.rows.length };
  tr.getCell(4).value = { formula: sumMerchants("D"), result: round2(data.totalCredit) };
  tr.getCell(5).value = { formula: sumMerchants("E"), result: round2(data.totalDebit) };
  tr.getCell(6).value = { formula: "D" + rt + "-E" + rt, result: round2(data.totalCredit - data.totalDebit) };

  /* Styling of the main block */
  for (var r2 = 6; r2 <= rt; r2++) {
    var isSub = subtotalRows.indexOf(r2) !== -1, isTotal = r2 === rt, isShaded = shadedRows.indexOf(r2) !== -1;
    var isTrHead = trHeadRows.indexOf(r2) !== -1, isTrSub = trSubRows.indexOf(r2) !== -1;
    var isTrDetail = trDetRows.indexOf(r2) !== -1, isTrAny = isTrHead || isTrSub || isTrDetail;
    for (var c2 = 1; c2 <= 6; c2++) {
      var cc = ws2.getRow(r2).getCell(c2);
      cc.border = BOX;
      cc.font = {
        name: "Arial", size: isTrHead ? 9 : 10, bold: isSub || isTotal || isTrHead || isTrSub,
        italic: (isSub || isTrSub) && c2 === 2,
        color: isTrAny && c2 > 1 ? { argb: TR_TEXT } : undefined
      };
      cc.alignment = {
        horizontal: c2 <= 2 ? "left" : c2 === 3 ? "center" : "right",
        /* "center" is outside ExcelJS's types; kept so the file does not change. */
        vertical: (c2 === 1 ? "middle" : "center") as "middle", wrapText: c2 <= 2,
        indent: c2 === 2 && isTrDetail ? 3 : 1
      };
      if (c2 === 3) cc.numFmt = "#,##0";
      if (c2 >= 4) cc.numFmt = MONEY_N;
      /* Column A is merged per merchant: the block's shading rules. */
      if (c2 === 1 && !isTotal) {
        if (isShaded) cc.fill = solid(SOFT);
        continue;
      }
      if (isTotal) cc.fill = solid(BAND);
      else if (isTrHead || isTrSub) cc.fill = solid(TR_HEAD);
      else if (isTrDetail) cc.fill = solid(TR_SOFT);
      else if (isSub) cc.fill = solid(GREY);
      else if (isShaded) cc.fill = solid(SOFT);
    }
  }
  trHeadRows.forEach(function (r) { ws2.mergeCells(r, 2, r, 6); });
  /* A single merchant cell per block. */
  merges.forEach(function (m) { if (m[1] > m[0]) ws2.mergeCells(m[0], 1, m[1], 1); });

  /* --- block 2: totals by concept (all merchants together) --- */
  n = rt + 2;
  banner(n, "TOTALES POR CONCEPTO", 11, "FFFFFFFF", NAVY);
  n++;
  var hc = ws2.getRow(n);
  ["Concepto", "", "Nº de op.", "Crédito (CUP)", "Débito (CUP)", "Neto (CUP)"].forEach(function (h, i) {
    var c = hc.getCell(i + 1);
    c.value = h;
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: NAVY } };
    c.fill = solid(BAND);
    c.alignment = { horizontal: i < 2 ? "left" : i === 2 ? "center" : "right", indent: 1 };
    c.border = BOX;
  });
  ws2.mergeCells(n, 1, n, 2);

  var conceptRows: number[] = [], transitRows: number[] = [], trHeadRow = 0;
  /* Every concept, even with no operations (they show as zero):
     regular ones, then the Tránsito group with its header and subtotal. */
  ALL_CONCEPTS.forEach(function (con) {
    var isTr = TRANSIT_CONCEPTS.indexOf(con) !== -1;
    n++;
    if (isTr && !trHeadRow) {
      trHeadRow = n;
      transitHeader(n, 1);
      ws2.mergeCells(n, 1, n, 6);
      n++;
    }
    var g = byConcept[con] || { n: 0, cr: 0, db: 0 }, row = ws2.getRow(n);
    row.getCell(1).value = conceptLabel(con);
    row.getCell(3).value = { formula: "COUNTIF(" + K + "," + q(con) + ")", result: g.n };
    row.getCell(4).value = { formula: "SUMIF(" + K + "," + q(con) + "," + CR + ")", result: round2(g.cr) };
    row.getCell(5).value = { formula: "SUMIF(" + K + "," + q(con) + "," + DB + ")", result: round2(g.db) };
    row.getCell(6).value = { formula: "D" + n + "-E" + n, result: round2(g.cr - g.db) };
    ws2.mergeCells(n, 1, n, 2);
    conceptRows.push(n);
    if (isTr) transitRows.push(n);
  });
  n++;
  var trSubRow = n, ts = ws2.getRow(trSubRow);
  ts.getCell(1).value = "Subtotal Tránsito";
  ["C", "D", "E"].forEach(function (col, i) {
    ts.getCell(3 + i).value = { formula: sumRows(col, transitRows) };
  });
  ts.getCell(6).value = { formula: "D" + trSubRow + "-E" + trSubRow };
  ws2.mergeCells(trSubRow, 1, trSubRow, 2);
  /* TOTAL: adds up the concept rows only, never the subtotal. */
  n++;
  var ctRow = n, ct = ws2.getRow(ctRow);
  ct.getCell(1).value = "TOTAL";
  ct.getCell(3).value = { formula: sumRows("C", conceptRows), result: data.rows.length };
  ct.getCell(4).value = { formula: sumRows("D", conceptRows), result: round2(data.totalCredit) };
  ct.getCell(5).value = { formula: sumRows("E", conceptRows), result: round2(data.totalDebit) };
  ct.getCell(6).value = { formula: "D" + ctRow + "-E" + ctRow, result: round2(data.totalCredit - data.totalDebit) };
  ws2.mergeCells(ctRow, 1, ctRow, 2);

  for (var r3 = conceptRows[0]; r3 <= ctRow; r3++) {
    var isTrHead = r3 === trHeadRow || r3 === trSubRow, isTrDetail = transitRows.indexOf(r3) !== -1;
    for (var c4 = 1; c4 <= 6; c4++) {
      var c5 = ws2.getRow(r3).getCell(c4);
      c5.border = BOX;
      c5.font = {
        name: "Arial", size: r3 === trHeadRow ? 9 : 10, bold: r3 === ctRow || isTrHead, italic: r3 === trSubRow,
        color: isTrHead || isTrDetail ? { argb: TR_TEXT } : undefined
      };
      c5.alignment = { horizontal: c4 <= 2 ? "left" : c4 === 3 ? "center" : "right", indent: c4 === 1 && isTrDetail ? 3 : 1 };
      if (c4 === 3) c5.numFmt = "#,##0";
      if (c4 >= 4) c5.numFmt = MONEY_N;
      if (r3 === ctRow) c5.fill = solid(BAND);
      else if (isTrHead) c5.fill = solid(TR_HEAD);
      else if (isTrDetail) c5.fill = solid(TR_SOFT);
    }
  }

  /* --- block 3: period reconciliation --- */
  n = ctRow + 2;
  banner(n, "CUADRE DEL PERÍODO", 11, "FFFFFFFF", NAVY);
  var bankClosing = data.rows.length ? data.rows[data.rows.length - 1].bankBalance : data.opening;
  var reconciliation: [string, string, number | null, boolean][] = [
    ["Saldo inicial", "Movimientos!$G$2", data.opening, false],
    ["(+) Total créditos del período", "Movimientos!$F$" + tot, data.totalCredit, false],
    ["(−) Total débitos del período", "Movimientos!$E$" + tot, data.totalDebit, false],
    ["(=) Saldo final calculado", "Movimientos!$G$" + tot, data.closing, true],
    ["Saldo final según el banco", "Movimientos!$H$" + tot, bankClosing, false],
    ["Diferencia (debe ser 0.00)", "Movimientos!$I$" + tot, 0, true]
  ];
  var reconciliationStart = n + 1;
  reconciliation.forEach(function (it, i) {
    var rn = reconciliationStart + i, row = ws2.getRow(rn);
    row.getCell(1).value = it[0];
    row.getCell(5).value = { formula: it[1], result: it[2] as number };
    for (var c6 = 1; c6 <= 6; c6++) {
      var cq = row.getCell(c6);
      cq.border = BOX;
      cq.font = { name: "Arial", size: 10, bold: it[3], color: { argb: it[3] ? NAVY : "FF000000" } };
      cq.alignment = { horizontal: c6 <= 4 ? "left" : "right", indent: 1 };
      if (c6 >= 5) cq.numFmt = MONEY_N;
      if (it[3]) cq.fill = solid(BAND);
    }
    ws2.mergeCells(rn, 1, rn, 4);
    ws2.mergeCells(rn, 5, rn, 6);
  });

  var noticeRow = reconciliationStart + reconciliation.length + 1;
  var warning = ws2.getRow(noticeRow).getCell(1);
  warning.value = data.mismatches === 0
    ? "Cuadre correcto: el saldo calculado coincide con el del banco en todas las operaciones."
    : "ATENCIÓN: " + data.mismatches + " operación(es) con diferencia. Revise la columna Diferencia de la hoja Movimientos.";
  warning.font = {
    name: "Arial", size: 9, italic: true, bold: data.mismatches !== 0,
    color: { argb: data.mismatches === 0 ? "FF2E7D32" : "FFC62828" }
  };
  warning.alignment = { horizontal: "left", indent: 1 };
  ws2.mergeCells(noticeRow, 1, noticeRow, 6);
}
