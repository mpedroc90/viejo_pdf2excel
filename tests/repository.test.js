import { describe, it, expect, afterEach, vi } from "vitest";
import { LocalStorageRepository } from "../src/storage/localStorage.ts";

const repo = new LocalStorageRepository();
const empty = { aliases: {}, ignored: [], reviews: {}, concepts: {}, examples: {} };

afterEach(() => vi.unstubAllGlobals());

const stubStore = (initial = {}) => {
  const store = new Map(Object.entries(initial));
  vi.stubGlobal("localStorage", { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
  return store;
};

describe("LocalStorageRepository", () => {
  it("reads missing, broken or wrongly shaped keys as empty", async () => {
    stubStore({ "pdf2excel.alias": "[]", "pdf2excel.ignorados": "{}", "pdf2excel.revision": "{oops" });

    expect(await repo.load()).toEqual(empty);
  });

  it("writes only the parts in the patch", async () => {
    const store = stubStore({ "pdf2excel.alias": "kept as it was" });

    await repo.save({ ignored: ["KIOSCO FALSO"] });

    expect(Object.fromEntries(store)).toEqual({
      "pdf2excel.alias": "kept as it was",
      "pdf2excel.ignorados": '["KIOSCO FALSO"]'
    });
  });

  it("does not fail when storage is blocked", async () => {
    const blocked = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });

    expect(await repo.load()).toEqual(empty);
    await expect(repo.save({ reviews: {} })).resolves.toBeUndefined();
  });
});
