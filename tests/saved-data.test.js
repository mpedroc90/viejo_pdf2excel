import { readFileSync } from "node:fs";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { buildStatement } from "../js/domain/statement.ts";
import { buildTemplates } from "../js/domain/drain.ts";
import { saveExamples, readExamples } from "../js/storage/examples.ts";
import { setReview, readReviews } from "../js/storage/reviews.ts";
import { setConcept, readConcepts } from "../js/storage/concepts.ts";
import { unmatchedMerchants, applyAliases, saveChoice } from "../js/storage/aliases.ts";
import { inheritTemplates } from "../js/storage/inheritance.ts";

// localStorage content written by the version before the switch to English (issue #28).
// All data in it is invented. Do not regenerate it from newer code: it is the old format.
const sample = JSON.parse(readFileSync(new URL("fixtures/saved-data.json", import.meta.url), "utf8"));

let store;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  });
});
afterEach(() => vi.unstubAllGlobals());

const loadSample = () => Object.entries(sample).forEach(([k, v]) => store.set(k, JSON.stringify(v)));
const stored = () => Object.fromEntries([...store].map(([k, v]) => [k, JSON.parse(v)]));

// The statement the sample was made from.
const tx = (o) => ({ page: 1, date: "", ref: ["R"], obs: [""], oper: "CR", amount: ["1.00"], balance: [""], ...o });
const statement = () => buildStatement([
  tx({ date: "01/09/2026", obs: ["COMERCIO: Bodega Inventada .DATOS BENEFI DET PAGO pan COMISION FECHA: 31.08.26 VENCTO 02.09.26 .DET PAGO"] }),
  tx({ oper: "DB", obs: ["COBRO POR COMISION A COMERCIO 4235584"] }),
  tx({ obs: ["COMERCIO: Kiosco Falso .DATOS BENEFI DET PAGO ron .DET PAGO"] })
], {});

describe("data saved by an earlier version", () => {
  it("is read back unchanged", () => {
    loadSample();

    expect(readReviews()).toEqual(sample["pdf2excel.revision"]);
    expect(readConcepts()).toEqual(sample["pdf2excel.conceptos"]);
    expect(readExamples()).toEqual(sample["pdf2excel.ejemplos"]);
  });

  it("still applies merchant aliases and ignored names", () => {
    loadSample();
    const data = statement();

    expect(unmatchedMerchants(data)).toEqual([]);
    expect(applyAliases(data).rows.map((r) => r.merchant)).toEqual([
      "4235585 - Tienda Merkhogar", "4235584 - Tienda La Tuya", "Kiosco Falso"
    ]);
  });

  it("still matches the templates of the same statement", () => {
    loadSample();
    const ps = buildTemplates(statement().rows);

    const warnings = inheritTemplates(ps);

    expect(Object.values(warnings)).not.toContain("nueva");
    expect(stored()).toEqual(sample);
  });

  it("is written in the same format", () => {
    const data = statement();
    const ps = buildTemplates(data.rows);

    saveExamples(ps);
    setReview(ps[0].key, "ok");
    setReview(ps[1].key, "mal");
    setConcept(ps[0].key, "CR", "Nómina");
    saveChoice(unmatchedMerchants(data), ["4235585", ""]);

    expect(stored()).toEqual(sample);
  });
});
