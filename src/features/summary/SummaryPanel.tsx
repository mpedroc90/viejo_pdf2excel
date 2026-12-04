/* Summary of the loaded statement: metadata, tiles, balance check, charts and tables. */
import { useMemo } from "react";
import { summarize } from "../../domain/summary.ts";
import type { Statement } from "../../types.ts";
import { BalanceCheck } from "./BalanceCheck.tsx";
import { BalanceLine, Bars } from "./charts.tsx";
import { SummaryTable } from "./SummaryTable.tsx";
import { Tiles } from "./Tiles.tsx";

function Meta({ data }: { data: Statement }) {
  const items: [string, string | number | undefined][] = [
    ["Cuenta", data.meta.account], ["Período", data.meta.period], ["Páginas", data.meta.pages], ["Operaciones", data.rows.length]
  ];
  return items.map(([label, value], i) => (value || i > 1) && <div key={label}>{label} <b><span>{value}</span></b></div>);
}

/* With no data the containers stay, empty. */
export function SummaryPanel({ data }: { data: Statement | null }) {
  const summary = useMemo(() => data && summarize(data), [data]);
  const total = data && { n: data.rows.length, cr: data.totalCredit, db: data.totalDebit };
  return (
    <>
      <div className="meta" id="meta">{data && <Meta data={data} />}</div>

      <div className="tiles" id="tiles">{data && <Tiles data={data} />}</div>

      <BalanceCheck data={data} />

      <div className="charts">
        <figure className="chart wide"><figcaption>Evolución del saldo</figcaption>
          <div id="chart-balance">{data && <BalanceLine opening={data.opening} rows={data.rows} />}</div></figure>
        <figure className="chart"><figcaption>Por concepto <span className="legend"><i className="cr"></i>Crédito <i className="db"></i>Débito</span></figcaption>
          <div id="chart-concepts">{summary && <Bars items={summary.concepts} />}</div></figure>
        <figure className="chart"><figcaption>Por comercio <span className="legend"><i className="cr"></i>Crédito <i className="db"></i>Débito</span></figcaption>
          <div id="chart-merchants">{summary && <Bars items={summary.merchants} />}</div></figure>
      </div>

      <div className="summary">
        <div><h3>Resumen por concepto</h3>
          <div id="tbl-concepts">{summary && total && <SummaryTable title="Concepto" items={summary.concepts} total={total} />}</div></div>
        <div><h3>Resumen por comercio</h3>
          <div id="tbl-merchants">{summary && total && <SummaryTable title="Comercio" items={summary.merchants} total={total} />}</div></div>
      </div>
    </>
  );
}
