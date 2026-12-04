import { describe, it, expect } from "vitest";
import { applyConcepts, operOf } from "../src/domain/concepts.ts";

const makeRows = () => [
  { concept: "Otro", credit: 1, debit: null, date: "01/09/2026", obs: "venta" },
  { concept: "Comisión", credit: null, debit: 2, date: "01/09/2026", obs: "cargo" },
  { concept: "Tránsito · Otro", credit: 3, debit: null, date: "01/09/2026", obs: "FECHA: 31.08.26" }
];
const templates = [{ key: "p", ids: [0, 1, 2] }];
const conceptsOf = (rows) => rows.map((r) => r.concept);

describe("operOf", () => {
  it("is DB when there is a debit, even 0; CR otherwise", () => {
    expect(operOf({ debit: 0 })).toBe("DB");
    expect(operOf({ debit: null })).toBe("CR");
  });
});

describe("applyConcepts", () => {
  it("returns new rows and leaves its input untouched", () => {
    const input = makeRows();
    const rows = applyConcepts(input, templates, { p: "ok" }, { p: { CR: "Nómina", DB: "Bonificación" } });
    expect(input).toEqual(makeRows());
    expect(rows).not.toBe(input);
    rows.forEach((r, i) => expect(r).not.toBe(input[i]));
  });

  it("applies the chosen concept per direction, with Tránsito prefix when due", () => {
    const rows = applyConcepts(makeRows(), templates, { p: "ok" }, { p: { CR: "Nómina", DB: "Bonificación" } });
    expect(conceptsOf(rows)).toEqual(["Nómina", "Bonificación", "Tránsito · Nómina"]);
    expect(rows.map((r) => r.autoConcept)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });

  it("keeps the rule-based concept for a direction with no choice", () => {
    const rows = applyConcepts(makeRows(), templates, { p: "ok" }, { p: { DB: "Bonificación" } });
    expect(conceptsOf(rows)).toEqual(["Otro", "Bonificación", "Tránsito · Otro"]);
  });

  it.each([[{ p: "mal" }], [{}]])("applies nothing when the template is not accepted (%o)", (rev) => {
    const rows = applyConcepts(makeRows(), templates, rev, { p: { CR: "Nómina" } });
    expect(conceptsOf(rows)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });

  it("restores the rule-based concept when acceptance is withdrawn", () => {
    const applied = applyConcepts(makeRows(), templates, { p: "ok" }, { p: { CR: "Nómina" } });
    const rows = applyConcepts(applied, templates, {}, {});
    expect(conceptsOf(rows)).toEqual(["Otro", "Comisión", "Tránsito · Otro"]);
  });
});
