// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App.tsx";
import { LocalStorageRepository } from "../../src/storage/localStorage.ts";
import { statement } from "./setup.ts";

// pdf.js needs a browser: the parser is replaced by an invented statement.
const parser = vi.hoisted(() => ({ openPdf: vi.fn(), parseDoc: vi.fn() }));
vi.mock("../../src/pdf/parser.ts", () => parser);

const repo = new LocalStorageRepository();
const save = vi.spyOn(repo, "save");
const $ = (id: string) => document.getElementById(id)!;
const text = (id: string) => $(id).textContent;
const cards = () => [...document.querySelectorAll<HTMLDetailsElement>("details.card")];
const card = (part: string) => cards().find((c) => c.querySelector("code")!.textContent!.includes(part))!;
const chip = (label: string) => within($("tpl-chips")).getByText(label);
const saved = async () => repo.load();

beforeEach(() => {
  save.mockClear();
  parser.openPdf.mockResolvedValue({});
  parser.parseDoc.mockImplementation(async () => statement());
});

async function start() {
  render(<StrictMode><App repo={repo} /></StrictMode>);
  await waitFor(() => expect(text("tpl-note")).not.toBe(""));
}

const pdfFile = () => new File(["x"], "extracto.pdf", { type: "application/pdf" });

/* Loads through the picker and answers the alias dialog, if it opens. */
async function load(answer: "Ahora no" | "Guardar" | null = "Ahora no") {
  await userEvent.upload($("file") as HTMLInputElement, pdfFile());
  if (answer) await userEvent.click(await screen.findByText(answer));
  await waitFor(() => expect(($("dl") as HTMLButtonElement).disabled).toBe(false));
}

describe("shell and upload", () => {
  it("starts empty, with the download disabled", async () => {
    await start();

    expect($("sample-note").hidden).toBe(false);
    expect($("reset").hidden).toBe(true);
    expect(($("dl") as HTMLButtonElement).disabled).toBe(true);
    expect(text("dlhint")).toBe("Carga tu PDF para exportar.");
    expect(text("meta")).toBe("");
    expect(save).not.toHaveBeenCalled();
  });

  it("switches tabs keeping both panels", async () => {
    await start();
    expect($("panel-templates").hidden).toBe(true);

    await userEvent.click(screen.getByRole("tab", { name: "Plantillas" }));

    expect($("panel-templates").hidden).toBe(false);
    expect($("panel-summary").hidden).toBe(true);
    expect($("tab-templates").getAttribute("aria-selected")).toBe("true");
  });

  it("loads a dropped file and shows the summary", async () => {
    await start();

    fireEvent.drop($("drop"), { dataTransfer: { files: [pdfFile()] } });
    await userEvent.click(await screen.findByText("Ahora no"));

    await waitFor(() => expect(text("meta")).toContain("Operaciones 3"));
    expect(text("check")).toContain("3 operaciones");
    expect(document.querySelectorAll("#tbl-concepts tbody tr").length).toBeGreaterThan(0);
    expect($("sample-note").hidden).toBe(true);
  });

  it("rejects a file that is not a PDF", async () => {
    await start();

    fireEvent.drop($("drop"), { dataTransfer: { files: [new File(["x"], "nota.txt", { type: "text/plain" })] } });

    expect(text("error")).toBe("Ese archivo no es un PDF.");
    expect(parser.openPdf).not.toHaveBeenCalled();
  });

  it("shows the progress and then the error of a failed load", async () => {
    let fail!: (e: Error) => void;
    parser.parseDoc.mockImplementation((_pdf, onProgress) => {
      onProgress(1, 2);
      return new Promise((_ok, reject) => { fail = reject; });
    });
    await start();

    await userEvent.upload($("file") as HTMLInputElement, pdfFile());
    await waitFor(() => expect(text("status-text")).toBe("Procesando página 1 de 2…"));
    await act(async () => fail(new Error("roto")));

    expect(text("error")).toBe("No se pudo procesar el PDF: roto");
    expect($("status").hidden).toBe(true);
  });
});

describe("alias dialog in the load flow", () => {
  it("saves the choice, renames the merchant and does not ask again", async () => {
    await start();
    await userEvent.upload($("file") as HTMLInputElement, pdfFile());
    await userEvent.selectOptions(within(await screen.findByRole("dialog")).getByRole("combobox"), "4235585");
    await userEvent.click(screen.getByText("Guardar"));

    await waitFor(() => expect(text("tbl-merchants")).toContain("4235585 - Tienda Merkhogar"));
    expect(Object.values((await saved()).aliases)).toEqual([expect.objectContaining({ codigo: "4235585" })]);

    await userEvent.click($("reset"));
    await load(null);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ignores the names on «Ahora no»", async () => {
    await start();
    await load("Ahora no");

    expect((await saved()).ignored).toHaveLength(1);
  });
});

describe("templates tab", () => {
  it("saves the examples once per loaded PDF, under StrictMode", async () => {
    await start();
    await load();

    const withExamples = save.mock.calls.filter(([patch]) => patch.examples);
    expect(withExamples).toHaveLength(1);
    expect(cards()).toHaveLength(3);
    expect(text("tpl-prog")).toBe("Revisadas 0 de 3 · mostrando 3");
  });

  it("accepts a template with a chosen concept and applies it to the summary", async () => {
    await start();
    await load();
    const select = card("TRANSFERENCIA").querySelector("select")!;

    await userEvent.selectOptions(select, "Nómina");
    await waitFor(() => expect(text("tpl-list")).toContain("se aplica al marcar «Correcta»"));
    expect(text("tbl-concepts")).not.toContain("Nómina");

    await userEvent.click(within(card("TRANSFERENCIA")).getByText("✓ Aceptar"));

    await waitFor(() => expect(text("tbl-concepts")).toContain("Nómina"));
    expect(Object.values((await saved()).reviews)).toEqual(["ok"]);
    expect(Object.values((await saved()).concepts)).toEqual([{ CR: "Nómina" }]);
    // No longer pending.
    expect(cards()).toHaveLength(2);
  });

  it("restores the rule-based concept on «Corregir» and pending on «Quitar marca»", async () => {
    await start();
    await load();
    await userEvent.click(chip("Todas"));
    await userEvent.selectOptions(card("TRANSFERENCIA").querySelector("select")!, "Nómina");
    await userEvent.click(within(card("TRANSFERENCIA")).getByText("✓ Aceptar"));
    await waitFor(() => expect(text("tbl-concepts")).toContain("Nómina"));

    await userEvent.click(within(card("TRANSFERENCIA")).getByText("! Corregir", { selector: ".quick button" }));
    await waitFor(() => expect(text("tbl-concepts")).not.toContain("Nómina"));
    expect(card("TRANSFERENCIA").className).toContain("mal");
    expect(text("tpl-prog")).toBe("Revisadas 1 de 3 · 1 por corregir · mostrando 3");

    await userEvent.click(within(card("TRANSFERENCIA")).getByText("Quitar marca", { selector: ".quick button" }));
    await waitFor(() => expect(text("tpl-prog")).toBe("Revisadas 0 de 3 · mostrando 3"));
    expect((await saved()).reviews).toEqual({});
  });

  it("keeps one card open, closes it once marked and ignores its summary buttons", async () => {
    await start();
    await load();
    await userEvent.click(chip("Todas"));
    const [first, second] = cards() as [HTMLDetailsElement, HTMLDetailsElement];
    const openCards = () => cards().map((c) => c.open);

    await userEvent.click(first.querySelector("code")!);
    await waitFor(() => expect(openCards()).toEqual([true, false, false]));
    await userEvent.click(second.querySelector("code")!);
    await waitFor(() => expect(openCards()).toEqual([false, true, false]));

    // A button in another card's summary neither opens it nor closes the open one.
    await userEvent.click(first.querySelector<HTMLButtonElement>(".quick button")!);
    await waitFor(() => expect(first.className).toContain("ok"));
    expect(openCards()).toEqual([false, true, false]);

    await userEvent.click(within(second).getByText("✓ Correcta"));
    await waitFor(() => expect(openCards()).toEqual([false, false, false]));
  });

  it("filters by search without accents, by concept and by warning", async () => {
    await start();
    await load();
    const search = $("tpl-q") as HTMLInputElement;
    await userEvent.click($("tab-templates"));

    await userEvent.type(search, "transferencia automática");
    expect(cards()).toHaveLength(1);
    await userEvent.clear(search);

    await userEvent.selectOptions($("tpl-concept") as HTMLSelectElement, "Comisión");
    expect(cards()).toHaveLength(1);
    await userEvent.selectOptions($("tpl-concept") as HTMLSelectElement, "");

    await userEvent.selectOptions($("tpl-warning") as HTMLSelectElement, "sin-fecha");
    expect(cards()).toHaveLength(2);

    await userEvent.type(search, "no existe");
    expect(text("tpl-list")).toBe("No hay plantillas con este filtro o búsqueda.");
  });

  it("highlights with <mark> elements", async () => {
    await start();
    await load();

    expect(document.querySelector(".examples .text mark.m-con")).toBeTruthy();
  });

  it("shows saved templates without a PDF, at startup and after reset", async () => {
    await start();
    await load();
    await userEvent.click(within(card("TRANSFERENCIA")).getByText("✓ Aceptar"));
    await userEvent.click(within(card("COMISION A")).getByText("! Corregir", { selector: ".quick button" }));

    await userEvent.click($("reset"));
    await waitFor(() => expect(text("tpl-note")).toContain("guardada(s) de sesiones anteriores"));
    expect($("sample-note").hidden).toBe(false);
    expect(text("tiles")).toBe("");
    expect(($("dl") as HTMLButtonElement).disabled).toBe(true);
    // The "Pendientes" filter is kept, and both saved templates are reviewed.
    expect(cards()).toHaveLength(0);
    await userEvent.click(chip("Todas"));
    expect(cards()).toHaveLength(2);
    expect(card("TRANSFERENCIA").textContent).toContain("sin PDF cargado");
    expect(card("TRANSFERENCIA").textContent).toContain("se muestran los ejemplos guardados");
  });

  it("shows the inheritance warnings of the loaded PDF", async () => {
    await repo.save({ reviews: { "UNA PLANTILLA SIN PARECIDO ALGUNO": "ok" } });
    await start();
    expect(text("tpl-note")).toContain("1 plantilla(s) guardada(s)");

    await load();

    expect(text("tpl-list")).toContain("Plantilla nueva (no está en las guardadas)");
  });
});
