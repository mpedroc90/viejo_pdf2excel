import { fmt } from "../../util.ts";
import type { Total } from "../../domain/summary.ts";

export function SummaryTable({ title, items, total }: {
  title: string;
  items: Total[];
  total: { n: number; cr: number; db: number };
}) {
  return (
    <table className="sum">
      <thead><tr><th>{title}</th><th>Op.</th><th>Crédito</th><th>Débito</th><th>Neto</th></tr></thead>
      <tbody>
        {items.map((g) => (
          <tr key={g.k}><td>{g.k}</td><td>{g.n}</td><td className="cr">{fmt(g.cr)}</td><td className="db">{fmt(g.db)}</td><td>{fmt(g.net)}</td></tr>
        ))}
      </tbody>
      <tfoot>
        <tr><td>Total</td><td>{total.n}</td><td>{fmt(total.cr)}</td><td>{fmt(total.db)}</td><td>{fmt(total.cr - total.db)}</td></tr>
      </tfoot>
    </table>
  );
}
