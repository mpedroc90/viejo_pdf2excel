/* Builds the Excel workbook (ExcelJS) from the statement. */
import ExcelJS from "exceljs";
import type { Meta, Statement } from "../types.ts";
import { addTransactions } from "./transactionsSheet.ts";
import { addSummary } from "./summarySheet.ts";

export function buildWorkbook(data: Statement) {
  var wb = new ExcelJS.Workbook();
  wb.created = new Date();
  var sheetRows = addTransactions(wb, data);
  addSummary(wb, data, sheetRows);
  return wb;
}

export function fileName(meta: Meta) {
  var p = (meta.period || meta.date || "").split(/\s*–\s*/);
  if (p.length === 2 && p[0] === p[1]) p = [p[0]];
  var per = p.join("_a_").replace(/\//g, "-").replace(/\s/g, "");
  return "Estado_de_Cuenta" + (meta.account ? "_" + meta.account : "") + (per ? "_" + per : "") + ".xlsx";
}
