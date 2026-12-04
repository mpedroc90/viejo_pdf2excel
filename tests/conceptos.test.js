import { describe, it, expect } from "vitest";
import { aplicaConceptos, operDe } from "../js/domain/conceptos.js";

const makeRows = () => [
  { concepto: "Otro", credito: 1, debito: null, fecha: "01/09/2026", obs: "venta" },
  { concepto: "Comisión", credito: null, debito: 2, fecha: "01/09/2026", obs: "cargo" },
  { concepto: "Tránsito · Otro", credito: 3, debito: null, fecha: "01/09/2026", obs: "FECHA: 31.08.26" }
];
const templates = [{ plantilla: "p", ids: [0, 1, 2] }];
const conceptsOf = (rows) => rows.map((r) => r.concepto);

describe("operDe", () => {
  it("is DB when there is a debit, even 0; CR otherwise", () => {
    expect(operDe({ debito: 0 })).toBe("DB");
    expect(operDe({ debito: null })).toBe("CR");
  });
});

describe("aplicaConceptos", () => {
  it("applies the chosen concept per direction, with Tránsito prefix when due", () => {
    const rows = makeRows();
    aplicaConceptos(rows, templates, { p: "ok" }, { p: { CR: "Nómina", DB: "Bonificación" } });
    expect(conceptsOf(rows)).toEqual(["Nómina", "Bonificación", "Tránsito · Nómina"]);
    expect(rows.map((r) => r.conceptoAuto)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });

  it("keeps the rule-based concept for a direction with no choice", () => {
    const rows = makeRows();
    aplicaConceptos(rows, templates, { p: "ok" }, { p: { DB: "Bonificación" } });
    expect(conceptsOf(rows)).toEqual(["Otro", "Bonificación", "Tránsito · Otro"]);
  });

  it.each([[{ p: "mal" }], [{}]])("applies nothing when the template is not accepted (%o)", (rev) => {
    const rows = makeRows();
    aplicaConceptos(rows, templates, rev, { p: { CR: "Nómina" } });
    expect(conceptsOf(rows)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });

  it("restores the rule-based concept when acceptance is withdrawn", () => {
    const rows = makeRows();
    aplicaConceptos(rows, templates, { p: "ok" }, { p: { CR: "Nómina" } });
    aplicaConceptos(rows, templates, {}, {});
    expect(conceptsOf(rows)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });
});
