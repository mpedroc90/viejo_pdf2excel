import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { buildStatement } from "../js/domain/statement.js";
import { buildWorkbook } from "../js/excel/workbook.js";

// All data below is invented.
const tx = (o) => ({ page: 1, date: "", ref: [""], obs: [""], oper: "CR", amount: ["0.00"], balance: [""], ...o });
const openingRow = tx({ date: "01/09/2026", obs: ["Saldo Inicial"], oper: "", balance: ["1,000.00"] });

function fullStatement() {
  return buildStatement([
    openingRow,
    tx({ date: "02/09/2026", ref: ["AA100"], obs: ["PAGO DE SERVICIO 4235584"], amount: ["500.00"], balance: ["1,500.00"] }),
    tx({ ref: ["AA101"], obs: ["COBRO POR COMISION A COMERCIO 4235584"], oper: "DB", amount: ["5.00"], balance: ["1,495.00"] }),
    tx({ date: "03/09/2026", ref: ["AA102"], obs: ["PAGO DE SERVICIO 4235584 FECHA: 31.08.26"], amount: ["200.00"], balance: ["1,695.00"] }),
    tx({ ref: ["AA103"], obs: ['PAGO DE SERVICIO COMERCIO: Kiosco "El Faro" .DATOS BENEFI'], amount: ["80.25"], balance: ["1,775.25"] }),
    tx({ date: "04/09/2026", ref: ["AA104"], obs: ["BONIFICACION A COMERCIO 4235585"], amount: ["10.10"], balance: ["1,785.35"] }),
    tx({ page: 2, ref: ["AA105"], obs: ["TRANSFERENCIA AUTOMATICA"], oper: "DB", amount: ["700.00"], balance: ["1,085.35"] }),
    tx({ page: 2, ref: ["AA106"], obs: ["NOMINA"], oper: "DB", amount: ["300.00"], balance: ["785.35"] }),
    tx({ page: 2, date: "05/09/2026", ref: ["AA107"], obs: ["Ajuste manual"], amount: ["14.65"], balance: ["800.00"] })
  ], { account: "0000111122223333", period: "01/09/2026 – 05/09/2026", pages: 2 });
}

// No account, no period, and the bank balance is off by 5.
function mismatchStatement() {
  return buildStatement([
    openingRow,
    tx({ date: "02/09/2026", ref: ["BB200"], obs: ["PAGO DE SERVICIO"], amount: ["10.00"], balance: ["1,015.00"] })
  ], { pages: 1 });
}

// JSON with sorted keys, so property order in the source does not affect the snapshot.
function stable(value) {
  return JSON.stringify(value, (key, v) =>
    v && v.constructor === Object ? Object.fromEntries(Object.entries(v).sort()) : v);
}

// Everything ExcelJS holds for a sheet, one line per cell so diffs stay readable.
function describeSheet(ws) {
  const { rows, merges, ...settings } = ws.model;
  const lines = Object.entries(settings).map(([k, v]) => `${k}: ${stable(v)}`);
  lines.push(`merges: ${stable([...merges].sort())}`);
  for (const { cells, ...row } of rows) {
    lines.push(`row ${row.number}: ${stable(row)}`);
    for (const { address, ...cell } of cells) lines.push(`  ${address}: ${stable(cell)}`);
  }
  return lines.join("\n") + "\n";
}

const describeWorkbook = (wb) =>
  `created: ${wb.created.toISOString()}\n\n` + wb.worksheets.map(describeSheet).join("\n");

const cell = (wb, sheet, address) => wb.getWorksheet(sheet).getCell(address).value;

// Finds the row by its label in column A, so the check does not depend on row numbers.
function rowByLabel(ws, label) {
  let found;
  ws.eachRow((row) => { if (row.getCell(1).value === label) found ??= row; });
  return found;
}

beforeAll(() => {
  // Run the vendored build as a plain script, like the page does: it defines globalThis.ExcelJS.
  runInThisContext(readFileSync(new URL("../vendor/exceljs.min.js", import.meta.url), "utf8"));
  // The workbook prints today's date: fix both the clock and the time zone.
  vi.stubEnv("TZ", "UTC");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-15T12:00:00Z"));
});

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("buildWorkbook", () => {
  it("matches the snapshot for a statement that balances", async () => {
    await expect(describeWorkbook(buildWorkbook(fullStatement())))
      .toMatchFileSnapshot("__snapshots__/workbook-full.txt");
  });

  it("matches the snapshot for a statement with a mismatch and no account or period", async () => {
    await expect(describeWorkbook(buildWorkbook(mismatchStatement())))
      .toMatchFileSnapshot("__snapshots__/workbook-mismatch.txt");
  });

  // Hand-computed figures: the snapshots only detect change, these check correctness.
  it("precomputes the totals of the statement", () => {
    const wb = buildWorkbook(fullStatement());
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(["Movimientos", "Resumen"]);
    expect(cell(wb, "Movimientos", "E11").result).toBe(1005);
    expect(cell(wb, "Movimientos", "F11").result).toBe(805);
    expect(cell(wb, "Movimientos", "G11").result).toBe(800);
    const total = rowByLabel(wb.getWorksheet("Resumen"), "TOTAL GENERAL");
    expect([3, 4, 5, 6].map((c) => total.getCell(c).value.result)).toEqual([8, 805, 1005, -200]);
  });

  it("leaves Diferencia at 0 on every row of a statement that balances", () => {
    const ws = buildWorkbook(fullStatement()).getWorksheet("Movimientos");
    const differences = [3, 4, 5, 6, 7, 8, 9, 10].map((r) => ws.getCell("I" + r).result);
    expect(differences).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });
});
