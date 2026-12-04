/* One row of a template: its text highlighted and what was extracted from it. */
import { DATE_FORMATS } from "../../domain/classify.ts";
import { segments } from "../../domain/templateView.ts";
import type { Alternative, Example as ExampleData } from "../../types.ts";

export function markClass(marks: string[]) { return marks.map((c) => "m-" + c).join(" "); }

function Highlighted({ texto, spans }: Pick<ExampleData, "texto" | "spans">) {
  return segments(texto, spans).map((s, i) =>
    s.marks.length ? <mark className={markClass(s.marks)} key={i}>{s.text}</mark> : s.text);
}

function Field({ name, cls, value, source }: { name: string; cls: string; value: string; source: string }) {
  return (
    <div className="field">
      <div className="field-name"><mark className={"m-" + cls}>{name}</mark></div>
      <div className="field-value">{value || <span className="missing">no se encontró</span>}</div>
      {source && <div className="detail">{source}</div>}
    </div>
  );
}

const TYPES = { fec: "Fecha", con: "Concepto" };

function AlternativeItem({ a }: { a: Alternative }) {
  const format = a.src && DATE_FORMATS[a.src] ? DATE_FORMATS[a.src] : a.src;
  return (
    <li>
      <mark className={"m-alt-" + a.tipo}>{TYPES[a.tipo] + " alterno"}</mark> «{a.texto}»
      {a.valor && <> → <b>{a.valor}</b></>}
      {a.tipo === "fec" && a.valor && !a.dif && " (misma fecha)"}
      {format && <> <span className="detail">{format}</span></>}
      {a.nota && <> <span className="detail">· {a.nota}</span></>}
      {a.dif && <> <span className="differs">distinto del usado</span></>}
    </li>
  );
}

export function Example({ e }: { e: ExampleData }) {
  const transit = e.fecha && e.fechaFila && e.fecha.slice(-7) !== e.fechaFila.slice(-7) && e.fecha.length > 7;
  const dateSource = e.fechaTxt
    ? "de «" + e.fechaTxt + "»" + (e.fechaFila ? " · fila: " + e.fechaFila : "") + (transit ? " · tránsito" : "")
    : "";
  return (
    <li>
      <div className="text"><Highlighted texto={e.texto} spans={e.spans} /></div>
      <div className="fields">
        <Field name="Concepto" cls="con" value={e.concepto} source={e.conceptoTxt ? "por «" + e.conceptoTxt + "»" : ""} />
        <Field name="Fecha" cls="fec" value={e.fecha} source={dateSource} />
        <Field name="Comercio" cls="com" value={e.comercio} source={e.comercioSrc} />
      </div>
      {e.alt.length > 0 && <ul className="alts">{e.alt.map((a, i) => <AlternativeItem a={a} key={i} />)}</ul>}
    </li>
  );
}
