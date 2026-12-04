import { fmt } from "../../util.ts";
import type { Statement } from "../../types.ts";

export function Tiles({ data }: { data: Statement }) {
  const tiles: [string, number, string][] = [
    ["Saldo inicial", data.opening, ""],
    ["Créditos", data.totalCredit, "cr"],
    ["Débitos", data.totalDebit, "db"],
    ["Saldo final", data.closing, ""]
  ];
  return tiles.map(([label, value, cls]) => (
    <div className="tile" key={label}><div className="k">{label}</div><div className={"v " + cls}>{fmt(value)}</div></div>
  ));
}
