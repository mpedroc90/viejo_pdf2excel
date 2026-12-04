import { describe, it, expect } from "vitest";
import { buildTemplates, similarity, align, tokenize } from "../src/domain/drain.ts";

const row = (obs, o) => ({ obs, credit: 1, debit: null, concept: "Otro", date: "01/09/2026", ...o });
const templatesOf = (rows) => buildTemplates(rows).map((p) => p.key);

describe("tokenize", () => {
  it.each([
    ["Tarjeta: 9200XXXX1234", ["Tarjeta:", "<*>"]],
    ["REF 1234 5678 ok", ["REF", "<*>", "ok"]],
    ["FECHA: 01.09.26", ["FECHA:", "<*>"]],
    ["COMERCIO: Bodega La Esquina .DATOS BENEFI", ["COMERCIO:", "<*>", ".DATOS", "BENEFI"]],
    ["", []]
  ])("'%s'", (text, tokens) => {
    expect(tokenize(text)).toEqual(tokens);
  });
});

describe("similarity", () => {
  it("is the fraction of equal positions", () => {
    expect(similarity(["a", "<*>", "c", "d"], ["a", "<*>", "x", "d"])).toBe(0.75);
  });

  it("is 0 for different token counts or empty lists", () => {
    expect(similarity(["a"], ["a", "b"])).toBe(0);
    expect(similarity([], [])).toBe(0);
  });
});

describe("align", () => {
  it("lets a multi <*> absorb several tokens", () => {
    expect(align(["a", "<*>", "d"], [false, true, false], ["a", "b", "c", "d"])).toEqual([0, 1, 1, 2]);
  });

  it("lets a single <*> match only one token", () => {
    expect(align(["a", "<*>", "d"], [false, false, false], ["a", "b", "c", "d"])).toBeNull();
    expect(align(["a", "<*>", "d"], [false, false, false], ["a", "b", "d"])).toEqual([0, 1, 2]);
  });
});

describe("buildTemplates", () => {
  const rows = [
    row("NOMINA mensual", { credit: null, debit: 5, concept: "Nómina" }),
    row("PAGO DE SERVICIO REF 111 FECHA: 01.09.26", { credit: 10, concept: "Pago recibido" }),
    row("PAGO DE SERVICIO REF 222 FECHA: 02.09.26", { credit: 20, concept: "Pago recibido" })
  ];

  it("summarises each group, most frequent first", () => {
    const [payment, payroll] = buildTemplates(rows);
    expect(payment).toMatchObject({
      key: "PAGO DE SERVICIO REF <*> FECHA: <*>",
      n: 2, cr: 30, db: 0, ids: [1, 2],
      concept: "Pago recibido",
      auto: { DB: "", CR: "Pago recibido" },
      marcas: [["con"], ["con"], ["con"], [], [], ["fec"], ["fec"]],
      fechaSrc: "FECHA", comercioSrc: "",
      sample: "PAGO DE SERVICIO REF 111 FECHA: 01.09.26",
      warnings: ["sin-comercio"]
    });
    expect(payment.ejemplos[0]).toMatchObject({
      concepto: "Pago recibido", conceptoTxt: "PAGO DE SERVICIO",
      fecha: "01/09/2026", fechaTxt: "FECHA: 01.09.26", fechaFila: "01/09/2026"
    });
    expect(payroll).toMatchObject({
      n: 1, cr: 0, db: 5, auto: { DB: "Nómina", CR: "" }, warnings: ["sin-fecha", "sin-comercio"]
    });
  });

  it("keeps at most five examples", () => {
    const six = [1, 2, 3, 4, 5, 6].map((n) => row("REF " + n));
    expect(buildTemplates(six)[0].ejemplos).toHaveLength(5);
  });

  it("generalises the word that changes", () => {
    expect(templatesOf([row("PAGO DE JUAN ok"), row("PAGO DE ANA ok")])).toEqual(["PAGO DE <*> ok"]);
  });

  it("merges names with different word counts in the second pass", () => {
    const [p, ...rest] = buildTemplates([
      row("PAGO DE JUAN PEREZ ok"), row("PAGO DE ANA LOPEZ ok"), row("PAGO DE LUIS ok")
    ]);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ key: "PAGO DE <*> ok", multi: [false, false, true, false], ids: [0, 1, 2] });
  });

  it("merges a group whose text fits another's multi <*>", () => {
    const [p, ...rest] = buildTemplates([
      row("PAGO DE JUAN PEREZ ok"), row("PAGO DE ANA LOPEZ ok"), row("PAGO DE MARIA DEL SOL ok")
    ]);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ key: "PAGO DE <*> ok", ids: [0, 1, 2] });
  });

  it("merges groups the tree split apart when they do not contradict", () => {
    expect(templatesOf([row("REF 5 pago"), row("REF abc pago")])).toEqual(["REF <*> pago"]);
  });

  it("does not merge groups with different leading fixed words", () => {
    expect(templatesOf([row("VENTA pan hoy"), row("VENTA ron hoy")])).toEqual(["VENTA pan hoy", "VENTA ron hoy"]);
  });

  it("takes the rule-based concept, without Tránsito prefix or applied choice", () => {
    const [p] = buildTemplates([
      row("REF 1", { concept: "Tránsito · Nómina" }),
      row("REF 2", { concept: "Elegido", autoConcept: "Nómina" })
    ]);
    expect(p.concept).toBe("Nómina");
    expect(p.warnings).not.toContain("mixto");
  });

  it("warns when a group's rows have different concepts", () => {
    const [p] = buildTemplates([row("REF 1", { concept: "Nómina" }), row("REF 2", { concept: "Otro" })]);
    expect(p.warnings).toContain("mixto");
  });

  it("warns about another date and concept that go unused", () => {
    const [p] = buildTemplates([row("COMISION DET PAGO FECHA: 01.09.26 VENCTO 31.08.26")]);
    expect(p.warnings).toEqual(["sin-comercio", "alt-fec", "alt-con"]);
  });
});
