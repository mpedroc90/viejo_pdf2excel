import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("openPdf", () => {
  it("opens the document with eval disabled (CVE-2024-4367)", async () => {
    const getDocument = vi.fn(() => ({ promise: Promise.resolve("document") }));
    vi.stubGlobal("pdfjsLib", { GlobalWorkerOptions: {}, getDocument });
    const { openPdf } = await import("../js/pdf/parser.js");

    await expect(openPdf(new Uint8Array([37, 80, 68, 70]).buffer)).resolves.toBe("document");

    expect(getDocument).toHaveBeenCalledExactlyOnceWith({
      data: new Uint8Array([37, 80, 68, 70]),
      isEvalSupported: false
    });
  });
});
