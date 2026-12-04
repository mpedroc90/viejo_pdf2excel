// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AliasDialog } from "../../src/features/aliases/AliasDialog.tsx";
import "./setup.ts";

const pending = [
  { key: "BODEGA UNO", name: "Bodega Uno", n: 1 },
  { key: "KIOSCO DOS", name: "Kiosco Dos", n: 3 }
];

function open() {
  const resolve = vi.fn();
  render(<StrictMode><AliasDialog request={{ id: 1, pending, resolve }} /></StrictMode>);
  return { resolve, dialog: document.getElementById("alias-dlg") as HTMLDialogElement };
}

describe("AliasDialog", () => {
  it("opens with one row per pending name and its operation count", () => {
    const { dialog, resolve } = open();

    expect(dialog.open).toBe(true);
    expect(screen.getByText("1 op.")).toBeTruthy();
    expect(screen.getByText("3 ops.")).toBeTruthy();
    expect(resolve).not.toHaveBeenCalled();
  });

  it("resolves with the chosen codes on «Guardar»", async () => {
    const { resolve, dialog } = open();

    await userEvent.selectOptions(screen.getAllByRole("combobox")[1]!, "4235585");
    await userEvent.click(screen.getByText("Guardar"));

    expect(resolve.mock.calls[0]).toEqual([["", "4235585"]]);
    expect(dialog.open).toBe(false);
  });

  it("resolves with null on «Ahora no»", async () => {
    const { resolve, dialog } = open();

    await userEvent.click(screen.getByText("Ahora no"));

    expect(resolve).toHaveBeenCalledExactlyOnceWith(null);
    expect(dialog.open).toBe(false);
  });

  it("resolves with null when closed some other way (Escape)", () => {
    const { resolve, dialog } = open();

    fireEvent(dialog, new Event("close"));

    expect(resolve).toHaveBeenCalledExactlyOnceWith(null);
  });
});
