/* Search, selectors, filter chips and review progress. */
import type { counts, Filter, Query } from "../../domain/templateView.ts";
import type { Warning } from "../../types.ts";
import { WARNINGS } from "./warnings.ts";

const FILTERS: [Filter, string][] = [
  ["all", "Todas"], ["pending", "Pendientes"], ["warnings", "Con avisos"], ["mal", "Marcadas para corregir"], ["ok", "Correctas"]
];

export function Toolbar({ query, onChange, options, progress }: {
  query: Query;
  onChange: (change: Partial<Query>) => void;
  /* null until there are templates to count. */
  options: ReturnType<typeof counts> | null;
  progress: string;
}) {
  return (
    <div className="tpl-bar">
      <input type="search" id="tpl-q" className="tpl-q" placeholder="Buscar en plantillas y ejemplos…"
        aria-label="Buscar plantillas por texto" autoComplete="off" value={query.q}
        onChange={(e) => onChange({ q: e.target.value })} />
      <select id="tpl-concept" className="tpl-sel" aria-label="Filtrar por concepto" value={query.concept}
        onChange={(e) => onChange({ concept: e.target.value })}>
        {options && (
          <>
            <option value="">Todos los conceptos</option>
            {Object.keys(options.concepts).sort().map((k) => <option value={k} key={k}>{k + " (" + options.concepts[k] + ")"}</option>)}
          </>
        )}
      </select>
      <select id="tpl-warning" className="tpl-sel" aria-label="Filtrar por aviso" value={query.warning}
        onChange={(e) => onChange({ warning: e.target.value })}>
        {options && (
          <>
            <option value="">Todos los avisos</option>
            <option value="none">{"Sin avisos (" + options.noWarnings + ")"}</option>
            {(Object.keys(WARNINGS) as Warning[]).filter((a) => options.warnings[a]).map((a) => (
              <option value={a} key={a}>{WARNINGS[a] + " (" + options.warnings[a] + ")"}</option>
            ))}
          </>
        )}
      </select>
      <div className="chips" id="tpl-chips" role="group" aria-label="Filtrar plantillas">
        {options && FILTERS.map(([filter, label]) => (
          <button className="chip" key={filter} aria-pressed={query.filter === filter} onClick={() => onChange({ filter })}>{label}</button>
        ))}
      </div>
      <span className="prog" id="tpl-prog">{progress}</span>
    </div>
  );
}
