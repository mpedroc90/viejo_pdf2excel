import { fmt } from "../../util.ts";
import type { Statement } from "../../types.ts";

export function BalanceCheck({ data }: { data: Statement | null }) {
  if (!data) return <div className="check" id="check"></div>;
  if (data.mismatches === 0) {
    return (
      <div className="check ok" id="check">
        <span className="mark">✓</span>
        <span>{"El saldo calculado coincide con el saldo impreso en las " + data.rows.length + " operaciones. Cierre: " + fmt(data.closing) + " CUP."}</span>
      </div>
    );
  }
  return (
    <div className="check bad" id="check">
      <span className="mark">!</span>
      <span>{data.mismatches} fila(s) no cuadran con el saldo impreso en el PDF. Revísalas en la columna <i>Diferencia</i> del Excel antes de usarlo.</span>
    </div>
  );
}
