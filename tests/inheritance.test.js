import { describe, it, expect, beforeEach } from "vitest";
import { inheritTemplates, withWarnings } from "../src/domain/inheritance.ts";

const REVIEWS = "reviews";
const CONCEPTS = "concepts";
const EXAMPLES = "examples";

let data;
beforeEach(() => { data = { reviews: {}, concepts: {}, examples: {} }; });

const save = (part, value) => { data[part] = value; };
const saved = (part) => data[part];
/* Runs inheritance, checks it left its input alone, and applies the patch it returned. */
const inherit = (templates) => {
  const before = structuredClone(data);
  const { patch, warnings } = inheritTemplates(data, templates);
  expect(data).toEqual(before);
  data = { ...data, ...patch };
  return warnings;
};
const example = (text) => ({ ejemplos: [{ texto: text }], marcas: [], fechaSrc: "", comercioSrc: "" });
const template = (key) => ({ key: key, tokens: key.split(" "), warnings: [] });

/* Invented templates: OLD and NEW differ in one token of four, so they are related. */
const OLD = "PAGO TIENDA SOL MADRID";
const NEW = "PAGO TIENDA <*> MADRID";

describe("inheritTemplates", () => {
  it("gives a new template the review and concepts of a related saved one", () => {
    save(REVIEWS, { [OLD]: "ok" });
    save(CONCEPTS, { [OLD]: { DB: "Compra", CR: "Devolución" } });
    const p = template(NEW);

    const warnings = inherit([p]);

    expect(warnings).toEqual({ [p.key]: "heredada" });
    expect(saved(REVIEWS)).toEqual({ [NEW]: "ok" });
    expect(saved(CONCEPTS)).toEqual({ [NEW]: { DB: "Compra", CR: "Devolución" } });
  });

  it("removes the replaced keys from every store and keeps the unrelated ones", () => {
    const OTHER = "ABONO NOMINA MENSUAL EMPRESA";
    save(REVIEWS, { [OLD]: "ok", [OTHER]: "mal" });
    save(CONCEPTS, { [OLD]: { DB: "Compra" }, [OTHER]: { CR: "Nómina" } });
    save(EXAMPLES, { [OLD]: example("old"), [OTHER]: example("other") });

    inherit([template(NEW)]);

    expect(saved(REVIEWS)).toEqual({ [NEW]: "ok", [OTHER]: "mal" });
    expect(saved(CONCEPTS)).toEqual({ [NEW]: { DB: "Compra" }, [OTHER]: { CR: "Nómina" } });
    expect(saved(EXAMPLES)).toEqual({ [OTHER]: example("other") });
  });

  it("replaces a saved template known only by its examples", () => {
    save(EXAMPLES, { [OLD]: example("old") });
    const p = template(NEW);

    const warnings = inherit([p]);

    expect(warnings).toEqual({ [p.key]: "heredada" });
    expect(saved(REVIEWS)).toEqual({});
    expect(saved(CONCEPTS)).toEqual({});
    expect(saved(EXAMPLES)).toEqual({});
  });

  /* "PAGO TIENDA SOL MAR": half the tokens equal to NEW, so also related. */
  const OLD_2 = "PAGO TIENDA SOL MAR";

  it("marks the template to be corrected when the inherited reviews disagree", () => {
    save(REVIEWS, { [OLD]: "ok", [OLD_2]: "mal" });
    const p = template(NEW);

    const warnings = inherit([p]);

    expect(warnings).toEqual({ [p.key]: "conflicto-herencia" });
    expect(saved(REVIEWS)).toEqual({ [NEW]: "mal" });
  });

  it("drops only the direction whose concepts disagree, even if both reviews were ok", () => {
    save(REVIEWS, { [OLD]: "ok", [OLD_2]: "ok" });
    save(CONCEPTS, { [OLD]: { DB: "Compra", CR: "Devolución" }, [OLD_2]: { DB: "Comisión", CR: "Devolución" } });
    const p = template(NEW);

    const warnings = inherit([p]);

    expect(warnings).toEqual({ [p.key]: "conflicto-herencia" });
    expect(saved(REVIEWS)).toEqual({ [NEW]: "mal" });
    expect(saved(CONCEPTS)).toEqual({ [NEW]: { CR: "Devolución" } });
  });

  it("marks to be corrected when concepts disagree and nothing was reviewed", () => {
    save(CONCEPTS, { [OLD]: { DB: "Compra" }, [OLD_2]: { DB: "Comisión" } });
    const p = template(NEW);

    const warnings = inherit([p]);

    expect(warnings).toEqual({ [p.key]: "conflicto-herencia" });
    expect(saved(REVIEWS)).toEqual({ [NEW]: "mal" });
    expect(saved(CONCEPTS)).toEqual({});
  });

  it("flags a template unlike any saved one as new and leaves the stores alone", () => {
    save(REVIEWS, { [OLD]: "ok" });
    const p = template("TRANSFERENCIA RECIBIDA DE <*>");

    const warnings = inherit([p]);

    expect(warnings).toEqual({ [p.key]: "nueva" });
    expect(saved(REVIEWS)).toEqual({ [OLD]: "ok" });
  });

  it("flags nothing on the first use, with nothing saved", () => {
    const p = template(NEW);

    const warnings = inherit([p]);

    expect(warnings).toEqual({});
    expect(data).toEqual({ reviews: {}, concepts: {}, examples: {} });
  });

  it("leaves an already saved template as it was", () => {
    save(REVIEWS, { [NEW]: "mal", [OLD]: "ok" });
    const p = template(NEW);

    const warnings = inherit([p]);

    expect(warnings).toEqual({});
    expect(saved(REVIEWS)).toEqual({ [NEW]: "mal", [OLD]: "ok" });
  });

  it("does not inherit from a saved template that is also in this PDF", () => {
    save(REVIEWS, { [OLD]: "ok" });
    const p = template(NEW);

    const warnings = inherit([p, template(OLD)]);

    expect(warnings).toEqual({ [p.key]: "nueva" });
    expect(saved(REVIEWS)).toEqual({ [OLD]: "ok" });
  });

  /* Too few equal positions for similarity: only the "<*>" wildcard relates them. */
  it("inherits through a wildcard covering a different number of words", () => {
    save(REVIEWS, { "COMPRA EN <*> <*> TARJETA": "ok" });
    const p = template("COMPRA EN BAR LA PLAZA TARJETA");

    const warnings = inherit([p]);

    expect(warnings).toEqual({ [p.key]: "heredada" });
    expect(saved(REVIEWS)).toEqual({ "COMPRA EN BAR LA PLAZA TARJETA": "ok" });
  });
});

describe("withWarnings", () => {
  it("adds the returned warnings to new templates and leaves the input untouched", () => {
    const p = { key: "a", warnings: ["mixto"] };
    const other = { key: "b", warnings: [] };

    const out = withWarnings([p, other], { a: "heredada" });

    expect(out.map((t) => t.warnings)).toEqual([["mixto", "heredada"], []]);
    expect(p.warnings).toEqual(["mixto"]);
  });
});
