import { describe, it, expect } from "vitest";
import { buildStatement, totales } from "../js/domain/statement.js";

const tx = (o) => ({ pagina: 1, fecha: "", ref: ["R1"], obs: ["Compra"], oper: "CR", imp: ["0.00"], saldo: [""], ...o });
const openingRow = tx({ fecha: "01/09/2026", obs: ["Saldo ", "Inicial"], oper: "", saldo: ["1,000.00"] });

describe("buildStatement", () => {
  it("fails when the PDF has no operations", () => {
    expect(() => buildStatement([], {})).toThrow("No se encontró ninguna operación en el PDF");
  });

  it("normalises each row", () => {
    const st = buildStatement([
      openingRow,
      tx({ pagina: 2, ref: ["AB 12", "34"], obs: ["PAGO DE ", "SERVICIO"], imp: ["1,250.50"], saldo: ["2,250.50"] })
    ], {});
    expect(st.rows).toEqual([{
      fecha: "01/09/2026", ref: "AB1234", desc: "PAGO DE SERVICIO", comercio: "", comercioPdf: "",
      comercioFijo: false, concepto: "Pago recibido", debito: null, credito: 1250.5,
      saldoBanco: 2250.5, obs: "PAGO DE SERVICIO", pagina: 2, saldoCalc: 2250.5, dif: 0
    }]);
  });

  it("computes balances and totals and carries the date forward", () => {
    const st = buildStatement([
      openingRow,
      tx({ imp: ["250.50"], saldo: ["1,250.50"] }),
      tx({ fecha: "02/09/2026", oper: "DB", imp: ["100.00"], saldo: ["1,150.50"] }),
      tx({ oper: "DB", imp: ["0.50"], saldo: ["1,150.00"] })
    ], {});
    expect(st.rows.map((r) => r.fecha)).toEqual(["01/09/2026", "02/09/2026", "02/09/2026"]);
    expect(st.rows.map((r) => r.saldoCalc)).toEqual([1250.5, 1150.5, 1150]);
    expect(st).toMatchObject({
      opening: 1000, closing: 1150, mismatches: 0, totalCredito: 250.5, totalDebito: 100.5
    });
  });

  it("counts rows whose balance does not match the bank's", () => {
    const st = buildStatement([openingRow, tx({ imp: ["10.00"], saldo: ["1,015.00"] })], {});
    expect(st.mismatches).toBe(1);
    expect(st.rows[0].dif).toBe(-5);
  });

  it("reports no difference when the row has no bank balance", () => {
    const st = buildStatement([openingRow, tx({ imp: ["10.00"] })], {});
    expect(st.rows[0]).toMatchObject({ saldoBanco: null, dif: 0 });
    expect(st.mismatches).toBe(0);
  });

  it("without a Saldo Inicial row, derives the opening balance from the first operation", () => {
    const st = buildStatement([tx({ oper: "DB", imp: ["30.00"], saldo: ["70.00"] })], {});
    expect(st).toMatchObject({ opening: 100, closing: 70, mismatches: 0 });
  });

  it("subtracts the first credit when deriving the opening balance", () => {
    const st = buildStatement([tx({ imp: ["30.00"], saldo: ["130.00"] })], {});
    expect(st).toMatchObject({ opening: 100, closing: 130, mismatches: 0 });
  });

  it("marks as Tránsito a row whose description belongs to another month", () => {
    const st = buildStatement([openingRow, tx({ obs: ["PAGO DE SERVICIO FECHA: 31.08.26"] })], {});
    expect(st.rows[0].concepto).toBe("Tránsito · Pago recibido");
  });

  it("fills in date and period in meta", () => {
    const meta = { periodo: "" };
    const st = buildStatement([openingRow, tx({ fecha: "30/09/2026" })], meta);
    expect(st.meta).toBe(meta);
    expect(meta).toEqual({ fecha: "30/09/2026", periodo: "30/09/2026" });
  });

  it("keeps the period already read from the PDF", () => {
    const st = buildStatement([openingRow, tx({})], { periodo: "01/09/2026 – 30/09/2026" });
    expect(st.meta.periodo).toBe("01/09/2026 – 30/09/2026");
  });
});

describe("totales", () => {
  it("adds up credits and debits", () => {
    expect(totales([{ credito: 5 }, { debito: 2 }, { credito: 1, debito: null }]))
      .toEqual({ totalCredito: 6, totalDebito: 2 });
  });
});
