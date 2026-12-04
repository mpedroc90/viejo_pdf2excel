import { describe, it, expect } from "vitest";
import { resumen } from "../js/domain/summary.js";

const rows = [
  { concepto: "Tránsito · Pago recibido", comercio: "Zeta", credito: 1 },
  { concepto: "Concepto propio", comercio: "", debito: 2 },
  { concepto: "Pago recibido", comercio: "Ámbar", credito: 0.1 },
  { concepto: "Pago recibido", comercio: "Ámbar", credito: 0.2 },
  { concepto: "Comisión", comercio: "Ámbar", debito: 0.05 }
];

describe("resumen", () => {
  it("agrupa por concepto en el orden de presentación, los desconocidos al final", () => {
    expect(resumen({ rows }).conceptos).toEqual([
      { k: "Pago recibido", n: 2, cr: 0.3, db: 0, neto: 0.3 },
      { k: "Comisión", n: 1, cr: 0, db: 0.05, neto: -0.05 },
      { k: "Tránsito · Pago recibido", n: 1, cr: 1, db: 0, neto: 1 },
      { k: "Concepto propio", n: 1, cr: 0, db: 2, neto: -2 }
    ]);
  });

  it("agrupa por comercio en orden alfabético español, sin comercio al final", () => {
    expect(resumen({ rows }).comercios).toEqual([
      { k: "Ámbar", n: 3, cr: 0.3, db: 0.05, neto: 0.25 },
      { k: "Zeta", n: 1, cr: 1, db: 0, neto: 1 },
      { k: "Sin comercio asociado", n: 1, cr: 0, db: 2, neto: -2 }
    ]);
  });

  it("deduce el concepto del texto si la fila no lo trae", () => {
    const data = { rows: [{ obs: "NOMINA", debito: 1 }, { desc: "DET PAGO", credito: 1 }] };
    expect(resumen(data).conceptos.map((c) => c.k)).toEqual(["Pago recibido", "Nómina"]);
  });
});
