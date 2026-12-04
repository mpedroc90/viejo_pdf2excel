/* One template to review by eye. */
import { Fragment, type MouseEvent } from "react";
import { CONCEPT_ORDER } from "../../config.ts";
import { DATE_FORMATS } from "../../domain/classify.ts";
import { DIRECTIONS, effectiveConcept } from "../../domain/templateView.ts";
import { fmt } from "../../util.ts";
import type { BaseConcept, Oper, ReviewState, Template, UserData } from "../../types.ts";
import { Example, markClass } from "./Example.tsx";
import { WARNINGS } from "./warnings.ts";

export interface CardActions {
  onReview: (key: string, status: ReviewState | "") => void;
  onConcept: (key: string, oper: Oper, concept: BaseConcept | "") => void;
}

type Props = CardActions & {
  p: Template;
  user: UserData;
  /* Rows in the loaded PDF, for the share of each template. */
  total: number;
  conflicts: string[];
  open: boolean;
  onToggle: (open: boolean) => void;
};

function Pattern({ p }: { p: Template }) {
  return p.tokens.map(function (t, i) {
    const m = p.marcas[i] || [];
    return <Fragment key={i}>{i > 0 && " "}{m.length ? <mark className={markClass(m)}>{t}</mark> : t}</Fragment>;
  });
}

/* One selector per direction that has rows. Choosing the rule-based concept removes the choice. */
function Concepts({ p, user, onConcept }: Pick<Props, "p" | "user" | "onConcept">) {
  const status = user.reviews[p.key], chosen = user.concepts[p.key] || {};
  const used = DIRECTIONS.filter(([oper]) => p.auto[oper]);
  /* Saved only (no PDF yet): no rules to compare with, the chosen one is shown.
     Accepted: the concept is fixed. To change it, remove the mark. */
  if (p.savedOnly || status === "ok") {
    return (
      <div className="choose">
        {used.map(([oper, label], i) => (
          <Fragment key={oper}>
            {i > 0 && " · "}
            <b>{(used.length > 1 ? label + ": " : "") + (p.savedOnly ? p.auto[oper] : effectiveConcept(p, oper, user))}</b>
          </Fragment>
        ))}
        {p.savedOnly && !used.length && <span className="detail">sin concepto elegido</span>}
      </div>
    );
  }
  return (
    <div className="choose">
      {used.map(function ([oper, label]) {
        const auto = p.auto[oper], current = chosen[oper] || (auto as BaseConcept);
        const list = CONCEPT_ORDER.includes(current) ? CONCEPT_ORDER : CONCEPT_ORDER.concat(current);
        return (
          <Fragment key={oper}>
            <label>{label}{" "}
              <select data-oper={oper} value={current} onChange={(e) => {
                const value = e.target.value as BaseConcept;
                onConcept(p.key, oper, value === auto ? "" : value);
              }}>
                {list.map((k) => <option value={k} key={k}>{k + (k === auto ? " (reglas)" : "")}</option>)}
              </select>
            </label>
            {chosen[oper] && <> <span className="detail">se aplica al marcar «Correcta»</span></>}
          </Fragment>
        );
      })}
    </div>
  );
}

export function TemplateCard({ p, user, total, conflicts, open, onToggle, onReview, onConcept }: Props) {
  const status = user.reviews[p.key] || "";
  const dateFormat = p.fechaSrc ? DATE_FORMATS[p.fechaSrc] || p.fechaSrc : "";

  function button(value: ReviewState | "", className: string, label: string) {
    return (
      <button className={className} onClick={(e: MouseEvent) => {
        e.preventDefault(); /* the button in the summary must not open/close the card */
        onReview(p.key, value);
      }}>{label}</button>
    );
  }

  const examples = <ol className="examples">{p.ejemplos.map((e, i) => <Example e={e} key={i} />)}</ol>;

  return (
    <details className={"card " + status} open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>
        <span className="state" aria-hidden="true">{status === "ok" ? "✓" : status === "mal" ? "!" : ""}</span>
        <span className="tp"><code><Pattern p={p} /></code></span>
        <span className="card-info">
          <Concepts p={p} user={user} onConcept={onConcept} />
          {" · " + (p.savedOnly ? "sin PDF cargado" : p.n + " op. (" + (p.n * 100 / total).toFixed(1) + "%)")}
        </span>
        {(p.warnings.length > 0 || conflicts.length > 0) && (
          <span className="warnings">
            {p.warnings.map((a) => <span className="warning" key={a}>{WARNINGS[a]}</span>)}
            {conflicts.map((c, i) => <span className="warning" key={i}>{c}</span>)}
          </span>
        )}
        <span className="quick">
          {status !== "ok" && button("ok", "btn", "✓ Aceptar")}
          {status !== "mal" && button("mal", "btn ghost", "! Corregir")}
          {status && button("", "btn ghost", "Quitar marca")}
        </span>
      </summary>
      <div className="card-body">
        <div className="totals">
          Crédito <b className="cr">{fmt(p.cr)}</b> · Débito <b className="db">{fmt(p.db)}</b>
          {dateFormat && <> · Formato de fecha: <code>{dateFormat}</code></>}
        </div>
        {p.savedOnly ? (
          <>
            <p className="detail">{"Plantilla guardada de una sesión anterior" +
              (p.ejemplos.length ? "; se muestran los ejemplos guardados." : ". Carga un PDF para ver ejemplos.")}</p>
            {p.ejemplos.length > 0 && examples}
          </>
        ) : (
          <>
            <h4>{"Ejemplos (" + p.ejemplos.length + " de " + p.n + ")"}</h4>
            {examples}
          </>
        )}
        <div className="review">
          {button("ok", "btn " + (status === "ok" ? "" : "ghost"), "✓ Correcta")}
          {button("mal", "btn " + (status === "mal" ? "" : "ghost"), "! Corregir")}
          {status && button("", "btn ghost", "Quitar marca")}
        </div>
      </div>
    </details>
  );
}
