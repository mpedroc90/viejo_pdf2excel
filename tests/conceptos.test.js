import { describe, it, expect } from "vitest";
import { aplicaConceptos, operDe } from "../js/domain/conceptos.js";

const filas = () => [
  { concepto: "Otro", credito: 1, debito: null, fecha: "01/09/2026", obs: "venta" },
  { concepto: "Comisión", credito: null, debito: 2, fecha: "01/09/2026", obs: "cargo" },
  { concepto: "Tránsito · Otro", credito: 3, debito: null, fecha: "01/09/2026", obs: "FECHA: 31.08.26" }
];
const ps = [{ plantilla: "p", ids: [0, 1, 2] }];
const conceptos = (rows) => rows.map((r) => r.concepto);

describe("operDe", () => {
  it("es DB si hay débito, aunque sea 0; CR si no", () => {
    expect(operDe({ debito: 0 })).toBe("DB");
    expect(operDe({ debito: null })).toBe("CR");
  });
});

describe("aplicaConceptos", () => {
  it("aplica el concepto elegido según el sentido, con prefijo de Tránsito si toca", () => {
    const rows = filas();
    aplicaConceptos(rows, ps, { p: "ok" }, { p: { CR: "Nómina", DB: "Bonificación" } });
    expect(conceptos(rows)).toEqual(["Nómina", "Bonificación", "Tránsito · Nómina"]);
    expect(rows.map((r) => r.conceptoAuto)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });

  it("deja el concepto por reglas en el sentido sin elección", () => {
    const rows = filas();
    aplicaConceptos(rows, ps, { p: "ok" }, { p: { DB: "Bonificación" } });
    expect(conceptos(rows)).toEqual(["Otro", "Bonificación", "Tránsito · Otro"]);
  });

  it.each([[{ p: "mal" }], [{}]])("no aplica nada si la plantilla no está aceptada (%o)", (rev) => {
    const rows = filas();
    aplicaConceptos(rows, ps, rev, { p: { CR: "Nómina" } });
    expect(conceptos(rows)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });

  it("vuelve al concepto por reglas cuando se retira la aceptación", () => {
    const rows = filas();
    aplicaConceptos(rows, ps, { p: "ok" }, { p: { CR: "Nómina" } });
    aplicaConceptos(rows, ps, {}, {});
    expect(conceptos(rows)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });
});
