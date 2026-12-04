import { describe, it, expect, vi, afterEach } from "vitest";

// pdf.js needs a browser: the parser only gets a stub of it.
const { getDocument } = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock("pdfjs-dist/build/pdf.min.js", () => ({ default: { GlobalWorkerOptions: {}, getDocument } }));

afterEach(() => {
  vi.resetModules();
});

describe("openPdf", () => {
  it("opens the document with eval disabled (CVE-2024-4367)", async () => {
    getDocument.mockReturnValue({ promise: Promise.resolve("document") });
    const { openPdf } = await import("../src/pdf/parser.ts");

    await expect(openPdf(new Uint8Array([37, 80, 68, 70]).buffer)).resolves.toBe("document");

    expect(getDocument).toHaveBeenCalledExactlyOnceWith({
      data: new Uint8Array([37, 80, 68, 70]),
      isEvalSupported: false
    });
  });
});

// Invented data. x positions follow the parser's default column layout.
const X = { date: 51.7, ref: 117.2, obs: 188.5, oper: 419.9, amount: 467.3, balance: 537.9 };
const item = (str, x, y, width = 20) => ({ str, transform: [1, 0, 0, 1, x, y], width });
// One printed line: line(700, { date: "01/09/2026", obs: "..." })
const line = (y, cells, x = X) => Object.entries(cells).map(([column, str]) => item(str, x[column], y));
const openingLine = line(700, { date: "01/09/2026", obs: "Saldo Inicial", balance: "1,000.00" });

async function parse(pages, onProgress = () => {}) {
  const { parseDoc } = await import("../src/pdf/parser.ts");
  return parseDoc({
    numPages: pages.length,
    getPage: async (n) => ({ getTextContent: async () => ({ items: pages[n - 1].flat() }) })
  }, onProgress);
}

describe("parseDoc", () => {
  it("rebuilds the six columns from text coordinates", async () => {
    const st = await parse([[
      openingLine,
      line(680, {
        date: "02/09/2026", ref: "AB1234", obs: "PAGO DE SERVICIO",
        oper: "CR", amount: "250.50", balance: "1,250.50"
      })
    ]]);

    expect(st.opening).toBe(1000);
    expect(st.rows).toEqual([expect.objectContaining({
      date: "02/09/2026", ref: "AB1234", obs: "PAGO DE SERVICIO",
      credit: 250.5, debit: null, bankBalance: 1250.5, page: 1
    })]);
  });

  it("takes the column positions from the page's header row", async () => {
    // Every column sits 60 points to the right of the default layout.
    const shifted = Object.fromEntries(Object.entries(X).map(([k, v]) => [k, v + 60]));
    const header = line(750, {
      date: "Fec.Contable", ref: "Ref.Origin", obs: "Observaciones",
      oper: "Oper", amount: "Importe", balance: "Saldo"
    }, shifted);

    const st = await parse([[
      header,
      line(700, { date: "01/09/2026", obs: "Saldo Inicial", balance: "1,000.00" }, shifted),
      line(680, { ref: "AB1234", obs: "PAGO", oper: "CR", amount: "1.00", balance: "1,001.00" }, shifted)
    ]]);

    expect(st.rows).toHaveLength(1);
    expect(st.rows[0]).toMatchObject({ ref: "AB1234", obs: "PAGO", credit: 1, bankBalance: 1001 });
  });

  it("spaces separated fragments of a cell and glues touching ones", async () => {
    const st = await parse([[
      openingLine,
      // Out of order on purpose. "PA" ends at x 200, where "GO" starts; "LUZ" is 10 points further.
      item("LUZ", 230, 680),
      item("GO", 200, 680.1),
      item("PA", X.obs, 680, 11.5),
      line(680, { oper: "DB", amount: "5.00", balance: "995.00" })
    ]]);

    expect(st.rows[0]).toMatchObject({ obs: "PAGO LUZ", debit: 5 });
  });

  it("joins multi-line observations, also across pages", async () => {
    const st = await parse([
      [
        openingLine,
        line(680, { ref: "AB12", obs: "PAGO DE ", oper: "CR", amount: "1,2", balance: "2,2" }),
        line(670, { ref: "34", obs: "SERVICIO DE", amount: "50.00", balance: "50.00" })
      ],
      [line(700, { obs: "AGUA" })]
    ]);

    expect(st.rows).toHaveLength(1);
    expect(st.rows[0]).toMatchObject({
      ref: "AB1234", credit: 1250, bankBalance: 2250, page: 1
    });
    // Lines are glued with no space: each one is trimmed first.
    expect(st.rows[0].obs).toBe("PAGO DESERVICIO DEAGUA");
  });

  it("carries the date to the following rows until a new one appears", async () => {
    const op = (y, date) => line(y, { ...(date && { date }), obs: "PAGO", oper: "CR", amount: "1.00" });

    const st = await parse([
      [openingLine, op(680), op(660, "03/09/2026"), op(640)],
      [op(700)]
    ]);

    expect(st.rows.map((r) => r.date)).toEqual(["01/09/2026", "03/09/2026", "03/09/2026", "03/09/2026"]);
    expect(st.rows.map((r) => r.page)).toEqual([1, 1, 1, 2]);
  });

  it("reads account and period and keeps page headers and footers out of the rows", async () => {
    const text = (str, y) => item(str, X.date, y, 200);

    const st = await parse([[
      text("Banca Remota", 800),
      text("EEssttaaddoo de Cuenta", 790),
      text("Cuenta: 0612 3456 7890", 780),
      text("Periodo:", 770),
      text("01/09/2026 hasta 30/09/2026", 760),
      openingLine,
      line(680, { obs: "PAGO", oper: "CR", amount: "1.00", balance: "1,001.00" }),
      item("https://www.bancaremota.bpa.cu", X.obs, 40)
    ]]);

    expect(st.meta).toMatchObject({
      account: "061234567890", period: "01/09/2026 – 30/09/2026", pages: 1
    });
    expect(st.rows).toHaveLength(1);
    expect(st.rows[0].obs).toBe("PAGO");
  });

  it("reports progress for each page, in order, and tolerates empty pages", async () => {
    const onProgress = vi.fn();

    const st = await parse([[openingLine], [item("  ", X.obs, 500)], []], onProgress);

    expect(onProgress.mock.calls).toEqual([[1, 3], [2, 3], [3, 3]]);
    expect(st.meta.pages).toBe(3);
    expect(st.rows).toEqual([]);
  });

  it("fails when no operation is found", async () => {
    await expect(parse([[item("Otro documento", X.obs, 700)]])).rejects.toThrow("No se encontró ninguna operación");
  });
});
