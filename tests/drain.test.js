import { describe, it, expect } from "vitest";
import { plantillas, similitud, alinea, tokeniza } from "../js/domain/drain.js";

const row = (obs, o) => ({ obs, credito: 1, debito: null, concepto: "Otro", fecha: "01/09/2026", ...o });
const templatesOf = (rows) => plantillas(rows).map((p) => p.plantilla);

describe("tokeniza", () => {
  it.each([
    ["Tarjeta: 9200XXXX1234", ["Tarjeta:", "<*>"]],
    ["REF 1234 5678 ok", ["REF", "<*>", "ok"]],
    ["FECHA: 01.09.26", ["FECHA:", "<*>"]],
    ["COMERCIO: Bodega La Esquina .DATOS BENEFI", ["COMERCIO:", "<*>", ".DATOS", "BENEFI"]],
    ["", []]
  ])("'%s'", (text, tokens) => {
    expect(tokeniza(text)).toEqual(tokens);
  });
});

describe("similitud", () => {
  it("is the fraction of equal positions", () => {
    expect(similitud(["a", "<*>", "c", "d"], ["a", "<*>", "x", "d"])).toBe(0.75);
  });

  it("is 0 for different token counts or empty lists", () => {
    expect(similitud(["a"], ["a", "b"])).toBe(0);
    expect(similitud([], [])).toBe(0);
  });
});

describe("alinea", () => {
  it("lets a multi <*> absorb several tokens", () => {
    expect(alinea(["a", "<*>", "d"], [false, true, false], ["a", "b", "c", "d"])).toEqual([0, 1, 1, 2]);
  });

  it("lets a single <*> match only one token", () => {
    expect(alinea(["a", "<*>", "d"], [false, false, false], ["a", "b", "c", "d"])).toBeNull();
    expect(alinea(["a", "<*>", "d"], [false, false, false], ["a", "b", "d"])).toEqual([0, 1, 2]);
  });
});

describe("plantillas", () => {
  const rows = [
    row("NOMINA mensual", { credito: null, debito: 5, concepto: "Nómina" }),
    row("PAGO DE SERVICIO REF 111 FECHA: 01.09.26", { credito: 10, concepto: "Pago recibido" }),
    row("PAGO DE SERVICIO REF 222 FECHA: 02.09.26", { credito: 20, concepto: "Pago recibido" })
  ];

  it("summarises each group, most frequent first", () => {
    const [payment, payroll] = plantillas(rows);
    expect(payment).toMatchObject({
      plantilla: "PAGO DE SERVICIO REF <*> FECHA: <*>",
      n: 2, cr: 30, db: 0, ids: [1, 2],
      concepto: "Pago recibido",
      auto: { DB: "", CR: "Pago recibido" },
      marcas: [["con"], ["con"], ["con"], [], [], ["fec"], ["fec"]],
      fechaSrc: "FECHA", comercioSrc: "",
      ejemplo: "PAGO DE SERVICIO REF 111 FECHA: 01.09.26",
      avisos: ["sin-comercio"]
    });
    expect(payment.ejemplos[0]).toMatchObject({
      concepto: "Pago recibido", conceptoTxt: "PAGO DE SERVICIO",
      fecha: "01/09/2026", fechaTxt: "FECHA: 01.09.26", fechaFila: "01/09/2026"
    });
    expect(payroll).toMatchObject({
      n: 1, cr: 0, db: 5, auto: { DB: "Nómina", CR: "" }, avisos: ["sin-fecha", "sin-comercio"]
    });
  });

  it("keeps at most five examples", () => {
    const six = [1, 2, 3, 4, 5, 6].map((n) => row("REF " + n));
    expect(plantillas(six)[0].ejemplos).toHaveLength(5);
  });

  it("generalises the word that changes", () => {
    expect(templatesOf([row("PAGO DE JUAN ok"), row("PAGO DE ANA ok")])).toEqual(["PAGO DE <*> ok"]);
  });

  it("merges names with different word counts in the second pass", () => {
    const [p, ...rest] = plantillas([
      row("PAGO DE JUAN PEREZ ok"), row("PAGO DE ANA LOPEZ ok"), row("PAGO DE LUIS ok")
    ]);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ plantilla: "PAGO DE <*> ok", multi: [false, false, true, false], ids: [0, 1, 2] });
  });

  it("merges a group whose text fits another's multi <*>", () => {
    const [p, ...rest] = plantillas([
      row("PAGO DE JUAN PEREZ ok"), row("PAGO DE ANA LOPEZ ok"), row("PAGO DE MARIA DEL SOL ok")
    ]);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ plantilla: "PAGO DE <*> ok", ids: [0, 1, 2] });
  });

  it("merges groups the tree split apart when they do not contradict", () => {
    expect(templatesOf([row("REF 5 pago"), row("REF abc pago")])).toEqual(["REF <*> pago"]);
  });

  it("does not merge groups with different leading fixed words", () => {
    expect(templatesOf([row("VENTA pan hoy"), row("VENTA ron hoy")])).toEqual(["VENTA pan hoy", "VENTA ron hoy"]);
  });

  it("takes the rule-based concept, without Tránsito prefix or applied choice", () => {
    const [p] = plantillas([
      row("REF 1", { concepto: "Tránsito · Nómina" }),
      row("REF 2", { concepto: "Elegido", conceptoAuto: "Nómina" })
    ]);
    expect(p.concepto).toBe("Nómina");
    expect(p.avisos).not.toContain("mixto");
  });

  it("warns when a group's rows have different concepts", () => {
    const [p] = plantillas([row("REF 1", { concepto: "Nómina" }), row("REF 2", { concepto: "Otro" })]);
    expect(p.avisos).toContain("mixto");
  });

  it("warns about another date and concept that go unused", () => {
    const [p] = plantillas([row("COMISION DET PAGO FECHA: 01.09.26 VENCTO 31.08.26")]);
    expect(p.avisos).toEqual(["sin-comercio", "alt-fec", "alt-con"]);
  });
});
