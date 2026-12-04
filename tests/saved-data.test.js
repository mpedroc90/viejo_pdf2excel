import { readFileSync } from "node:fs";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { buildStatement } from "../src/domain/statement.ts";
import { buildTemplates } from "../src/domain/drain.ts";
import { saveExamples, setReview, setConcept } from "../src/domain/marks.ts";
import { unmatchedMerchants, applyAliases, saveChoice } from "../src/domain/aliases.ts";
import { inheritTemplates } from "../src/domain/inheritance.ts";
import { LocalStorageRepository } from "../src/storage/localStorage.ts";
import { update } from "../src/storage/repository.ts";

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

const repo = new LocalStorageRepository();

describe("data saved by an earlier version", () => {
  it("is read back unchanged", async () => {
    loadSample();

    expect(await repo.load()).toEqual({
      aliases: sample["pdf2excel.alias"],
      ignored: sample["pdf2excel.ignorados"],
      reviews: sample["pdf2excel.revision"],
      concepts: sample["pdf2excel.conceptos"],
      examples: sample["pdf2excel.ejemplos"]
    });
  });

  it("still applies merchant aliases and ignored names", async () => {
    loadSample();
    const data = statement(), user = await repo.load();

    expect(unmatchedMerchants(data, user)).toEqual([]);
    expect(applyAliases(data, user).rows.map((r) => r.merchant)).toEqual([
      "4235585 - Tienda Merkhogar", "4235584 - Tienda La Tuya", "Kiosco Falso"
    ]);
  });

  it("still matches the templates of the same statement", async () => {
    loadSample();
    const ps = buildTemplates(statement().rows);

    const { patch, warnings } = inheritTemplates(await repo.load(), ps);

    expect(Object.values(warnings)).not.toContain("nueva");
    expect(patch).toEqual({});
  });

  it("is written in the same format", async () => {
    const data = statement();
    const ps = buildTemplates(data.rows);

    await update(repo, (d) => saveExamples(d, ps));
    await update(repo, (d) => setReview(d, ps[0].key, "ok"));
    await update(repo, (d) => setReview(d, ps[1].key, "mal"));
    await update(repo, (d) => setConcept(d, ps[0].key, "CR", "Nómina"));
    await update(repo, (d) => saveChoice(d, unmatchedMerchants(data, d), ["4235585", ""]));

    expect(stored()).toEqual(sample);
  });
});
