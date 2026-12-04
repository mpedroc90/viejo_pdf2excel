/* Charts without libraries: bars in HTML/CSS and balance line in SVG. */
import { fmt } from "../../util.ts";
import type { Total } from "../../domain/summary.ts";
import type { Row } from "../../types.ts";

/* Pair of bars (credit / debit) per item. */
export function Bars({ items }: { items: Total[] }) {
  const max = Math.max(1, ...items.map((i) => Math.max(i.cr, i.db)));
  return (
    <div className="bars">
      {items.map((i) => (
        <div className="bar-row" key={i.k}>
          <div className="bar-label" title={i.k}>{i.k}</div>
          <div className="bar-pair">
            <div className="bar cr" style={{ width: (i.cr / max * 100) + "%" }}></div><span>{fmt(i.cr)}</span>
            <div className="bar db" style={{ width: (i.db / max * 100) + "%" }}></div><span>{fmt(i.db)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/* Running balance across the operations. */
export function BalanceLine({ opening, rows }: { opening: number; rows: Pick<Row, "calcBalance">[] }) {
  const pts = [opening].concat(rows.map((r) => r.calcBalance));
  const W = 600, H = 180, P = 8;
  let lo = Math.min(...pts), hi = Math.max(...pts);
  if (hi === lo) { hi += 1; lo -= 1; }
  const path = pts.map(function (v, i) {
    const x = P + (pts.length > 1 ? i / (pts.length - 1) : 0) * (W - 2 * P);
    const y = P + (1 - (v - lo) / (hi - lo)) * (H - 2 * P);
    return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
  }).join(" ");
  return (
    <>
      <svg className="line" viewBox={"0 0 " + W + " " + H} preserveAspectRatio="none" role="img" aria-label="Evolución del saldo">
        <path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="line-axis"><span>{"Mín " + fmt(lo)}</span><span>{"Máx " + fmt(hi)}</span></div>
    </>
  );
}
