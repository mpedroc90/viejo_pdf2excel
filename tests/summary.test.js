import { describe, it, expect } from "vitest";
import { summarize } from "../src/domain/summary.ts";

const rows = [
  { concept: "Tránsito · Pago recibido", merchant: "Zeta", credit: 1 },
  { concept: "Concepto propio", merchant: "", debit: 2 },
  { concept: "Pago recibido", merchant: "Ámbar", credit: 0.1 },
  { concept: "Pago recibido", merchant: "Ámbar", credit: 0.2 },
  { concept: "Comisión", merchant: "Ámbar", debit: 0.05 }
];

describe("summarize", () => {
  it("groups by concept in display order, unknown ones last", () => {
    expect(summarize({ rows }).concepts).toEqual([
      { k: "Pago recibido", n: 2, cr: 0.3, db: 0, net: 0.3 },
      { k: "Comisión", n: 1, cr: 0, db: 0.05, net: -0.05 },
      { k: "Tránsito · Pago recibido", n: 1, cr: 1, db: 0, net: 1 },
      { k: "Concepto propio", n: 1, cr: 0, db: 2, net: -2 }
    ]);
  });

  it("groups by merchant in Spanish alphabetical order, no merchant last", () => {
    expect(summarize({ rows }).merchants).toEqual([
      { k: "Ámbar", n: 3, cr: 0.3, db: 0.05, net: 0.25 },
      { k: "Zeta", n: 1, cr: 1, db: 0, net: 1 },
      { k: "Sin comercio asociado", n: 1, cr: 0, db: 2, net: -2 }
    ]);
  });

  it("derives the concept from the text when the row has none", () => {
    const data = { rows: [{ obs: "NOMINA", debit: 1 }, { desc: "DET PAGO", credit: 1 }] };
    expect(summarize(data).concepts.map((c) => c.k)).toEqual(["Pago recibido", "Nómina"]);
  });
});
