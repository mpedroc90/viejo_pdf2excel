import { describe, it, expect } from "vitest";
import { buildStatement, totales } from "../js/domain/statement.js";

const tx = (o) => ({ pagina: 1, fecha: "", ref: ["R1"], obs: ["Compra"], oper: "CR", imp: ["0.00"], saldo: [""], ...o });
const inicial = tx({ fecha: "01/09/2026", obs: ["Saldo ", "Inicial"], oper: "", saldo: ["1,000.00"] });

describe("buildStatement", () => {
  it("falla si el PDF no trae operaciones", () => {
    expect(() => buildStatement([], {})).toThrow("No se encontró ninguna operación en el PDF");
  });

  it("normaliza cada fila", () => {
    const st = buildStatement([
      inicial,
      tx({ pagina: 2, ref: ["AB 12", "34"], obs: ["PAGO DE ", "SERVICIO"], imp: ["1,250.50"], saldo: ["2,250.50"] })
    ], {});
    expect(st.rows).toEqual([{
      fecha: "01/09/2026", ref: "AB1234", desc: "PAGO DE SERVICIO", comercio: "", comercioPdf: "",
      comercioFijo: false, concepto: "Pago recibido", debito: null, credito: 1250.5,
      saldoBanco: 2250.5, obs: "PAGO DE SERVICIO", pagina: 2, saldoCalc: 2250.5, dif: 0
    }]);
  });

  it("calcula saldos, totales y arrastra la fecha", () => {
    const st = buildStatement([
      inicial,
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

  it("cuenta las filas cuyo saldo no cuadra con el del banco", () => {
    const st = buildStatement([inicial, tx({ imp: ["10.00"], saldo: ["1,015.00"] })], {});
    expect(st.mismatches).toBe(1);
    expect(st.rows[0].dif).toBe(-5);
  });

  it("no marca diferencia si la fila no trae saldo del banco", () => {
    const st = buildStatement([inicial, tx({ imp: ["10.00"] })], {});
    expect(st.rows[0]).toMatchObject({ saldoBanco: null, dif: 0 });
    expect(st.mismatches).toBe(0);
  });

  it("sin fila de Saldo Inicial deduce el saldo de apertura de la primera operación", () => {
    const st = buildStatement([tx({ oper: "DB", imp: ["30.00"], saldo: ["70.00"] })], {});
    expect(st).toMatchObject({ opening: 100, closing: 70, mismatches: 0 });
  });

  it("al deducir la apertura resta el crédito de la primera operación", () => {
    const st = buildStatement([tx({ imp: ["30.00"], saldo: ["130.00"] })], {});
    expect(st).toMatchObject({ opening: 100, closing: 130, mismatches: 0 });
  });

  it("marca como Tránsito la fila cuya descripción es de otro mes", () => {
    const st = buildStatement([inicial, tx({ obs: ["PAGO DE SERVICIO FECHA: 31.08.26"] })], {});
    expect(st.rows[0].concepto).toBe("Tránsito · Pago recibido");
  });

  it("completa la fecha y el periodo en meta", () => {
    const meta = { periodo: "" };
    const st = buildStatement([inicial, tx({ fecha: "30/09/2026" })], meta);
    expect(st.meta).toBe(meta);
    expect(meta).toEqual({ fecha: "30/09/2026", periodo: "30/09/2026" });
  });

  it("respeta el periodo que ya venía del PDF", () => {
    const st = buildStatement([inicial, tx({})], { periodo: "01/09/2026 – 30/09/2026" });
    expect(st.meta.periodo).toBe("01/09/2026 – 30/09/2026");
  });
});

describe("totales", () => {
  it("suma créditos y débitos", () => {
    expect(totales([{ credito: 5 }, { debito: 2 }, { credito: 1, debito: null }]))
      .toEqual({ totalCredito: 6, totalDebito: 2 });
  });
});
