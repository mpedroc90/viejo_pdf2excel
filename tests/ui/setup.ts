/* What jsdom lacks, and invented data for the component tests. */
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { buildStatement } from "../../src/domain/statement.ts";
import type { RawTx } from "../../src/types.ts";

HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function (value?: string) {
  if (!this.open) return;
  this.open = false;
  if (value !== undefined) this.returnValue = value;
  this.dispatchEvent(new Event("close"));
};
window.scrollTo = () => {};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const tx = (o: Partial<RawTx>): RawTx =>
  ({ page: 1, date: "", ref: ["R"], obs: [""], oper: "CR", amount: ["1.00"], balance: [""], ...o });

/* One known merchant, one unknown one and one bank fee: three templates. */
export const statement = () => buildStatement([
  tx({ date: "01/09/2026", obs: ["COMERCIO: Bodega Inventada .DATOS BENEFI DET PAGO pan COMISION FECHA: 31.08.26 VENCTO 02.09.26 .DET PAGO"] }),
  tx({ oper: "DB", obs: ["COBRO POR COMISION A COMERCIO 4235584"] }),
  tx({ obs: ["TRANSFERENCIA AUTOMATICA HACIA LA CUENTA CENTRAL"] })
], { account: "000000000000", period: "01/09/2026 – 30/09/2026", pages: 1 });
