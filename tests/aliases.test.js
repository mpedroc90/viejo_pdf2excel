import { describe, it, expect } from "vitest";
import { applyAliases, saveChoice } from "../src/domain/aliases.ts";

// Invented data.
const user = { aliases: { "BODEGA INVENTADA": { codigo: "4235584" } }, ignored: [] };

const makeData = () => ({
  meta: { pages: 1 },
  rows: [
    { merchant: "Bodega Inventada", pdfMerchant: "Bodega Inventada", fixedMerchant: false },
    { merchant: "", pdfMerchant: "", fixedMerchant: false }
  ]
});

describe("applyAliases", () => {
  it("returns new rows and leaves its input untouched", () => {
    const input = makeData();

    const out = applyAliases(input, user);

    expect(out.rows.map((r) => r.merchant)).toEqual(["4235584 - Tienda La Tuya", ""]);
    expect(out.meta).toEqual(input.meta);
    expect(input).toEqual(makeData());
    out.rows.forEach((r, i) => expect(r).not.toBe(input.rows[i]));
  });
});

describe("saveChoice", () => {
  it("returns the new aliases and ignored names and leaves its input untouched", () => {
    const before = { aliases: {}, ignored: ["BODEGA INVENTADA"] };

    const out = saveChoice(before, [
      { key: "BODEGA INVENTADA", name: "Bodega Inventada" }, { key: "KIOSCO FALSO", name: "Kiosco Falso" }
    ], ["4235584", ""]);

    expect(out.aliases["BODEGA INVENTADA"].codigo).toBe("4235584");
    expect(out.ignored).toEqual(["KIOSCO FALSO"]);
    expect(before).toEqual({ aliases: {}, ignored: ["BODEGA INVENTADA"] });
  });
});
