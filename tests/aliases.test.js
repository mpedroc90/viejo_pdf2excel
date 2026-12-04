import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { applyAliases } from "../js/storage/aliases.ts";

// Invented data.
beforeEach(() => {
  const saved = { "pdf2excel.alias": JSON.stringify({ "BODEGA INVENTADA": { codigo: "4235584" } }) };
  vi.stubGlobal("localStorage", { getItem: (k) => saved[k] ?? null, setItem: () => {} });
});
afterEach(() => vi.unstubAllGlobals());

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

    const out = applyAliases(input);

    expect(out.rows.map((r) => r.merchant)).toEqual(["4235584 - Tienda La Tuya", ""]);
    expect(out.meta).toEqual(input.meta);
    expect(input).toEqual(makeData());
    out.rows.forEach((r, i) => expect(r).not.toBe(input.rows[i]));
  });
});
