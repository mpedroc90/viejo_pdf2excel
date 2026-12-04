import { describe, it, expect } from "vitest";
import { buildStatement, totals } from "../src/domain/statement.ts";

const tx = (o) => ({ page: 1, date: "", ref: ["R1"], obs: ["Compra"], oper: "CR", amount: ["0.00"], balance: [""], ...o });
const openingRow = tx({ date: "01/09/2026", obs: ["Saldo ", "Inicial"], oper: "", balance: ["1,000.00"] });

describe("buildStatement", () => {
  it("fails when the PDF has no operations", () => {
    expect(() => buildStatement([], {})).toThrow("No se encontró ninguna operación en el PDF");
  });

  it("normalises each row", () => {
    const st = buildStatement([
      openingRow,
      tx({ page: 2, ref: ["AB 12", "34"], obs: ["PAGO DE ", "SERVICIO"], amount: ["1,250.50"], balance: ["2,250.50"] })
    ], {});
    expect(st.rows).toEqual([{
      date: "01/09/2026", ref: "AB1234", desc: "PAGO DE SERVICIO", merchant: "", pdfMerchant: "",
      fixedMerchant: false, concept: "Pago recibido", debit: null, credit: 1250.5,
      bankBalance: 2250.5, obs: "PAGO DE SERVICIO", page: 2, calcBalance: 2250.5, diff: 0
    }]);
  });

  it("computes balances and totals and carries the date forward", () => {
    const st = buildStatement([
      openingRow,
      tx({ amount: ["250.50"], balance: ["1,250.50"] }),
      tx({ date: "02/09/2026", oper: "DB", amount: ["100.00"], balance: ["1,150.50"] }),
      tx({ oper: "DB", amount: ["0.50"], balance: ["1,150.00"] })
    ], {});
    expect(st.rows.map((r) => r.date)).toEqual(["01/09/2026", "02/09/2026", "02/09/2026"]);
    expect(st.rows.map((r) => r.calcBalance)).toEqual([1250.5, 1150.5, 1150]);
    expect(st).toMatchObject({
      opening: 1000, closing: 1150, mismatches: 0, totalCredit: 250.5, totalDebit: 100.5
    });
  });

  it("counts rows whose balance does not match the bank's", () => {
    const st = buildStatement([openingRow, tx({ amount: ["10.00"], balance: ["1,015.00"] })], {});
    expect(st.mismatches).toBe(1);
    expect(st.rows[0].diff).toBe(-5);
  });

  it("reports no difference when the row has no bank balance", () => {
    const st = buildStatement([openingRow, tx({ amount: ["10.00"] })], {});
    expect(st.rows[0]).toMatchObject({ bankBalance: null, diff: 0 });
    expect(st.mismatches).toBe(0);
  });

  it("without a Saldo Inicial row, derives the opening balance from the first operation", () => {
    const st = buildStatement([tx({ oper: "DB", amount: ["30.00"], balance: ["70.00"] })], {});
    expect(st).toMatchObject({ opening: 100, closing: 70, mismatches: 0 });
  });

  it("subtracts the first credit when deriving the opening balance", () => {
    const st = buildStatement([tx({ amount: ["30.00"], balance: ["130.00"] })], {});
    expect(st).toMatchObject({ opening: 100, closing: 130, mismatches: 0 });
  });

  it("marks as Tránsito a row whose description belongs to another month", () => {
    const st = buildStatement([openingRow, tx({ obs: ["PAGO DE SERVICIO FECHA: 31.08.26"] })], {});
    expect(st.rows[0].concept).toBe("Tránsito · Pago recibido");
  });

  it("fills in date and period in meta", () => {
    const meta = { period: "" };
    const st = buildStatement([openingRow, tx({ date: "30/09/2026" })], meta);
    expect(st.meta).toBe(meta);
    expect(meta).toEqual({ date: "30/09/2026", period: "30/09/2026" });
  });

  it("keeps the period already read from the PDF", () => {
    const st = buildStatement([openingRow, tx({})], { period: "01/09/2026 – 30/09/2026" });
    expect(st.meta.period).toBe("01/09/2026 – 30/09/2026");
  });
});

describe("totals", () => {
  it("adds up credits and debits", () => {
    expect(totals([{ credit: 5 }, { debit: 2 }, { credit: 1, debit: null }]))
      .toEqual({ totalCredit: 6, totalDebit: 2 });
  });
});
