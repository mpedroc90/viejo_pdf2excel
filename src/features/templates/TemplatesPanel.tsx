/* Templates tab: one card per template to review by eye. Stays mounted across loads, so the
   search and filters are kept. */
import { Fragment, useMemo, useState } from "react";
import { DATE_FORMATS } from "../../domain/classify.ts";
import { conflicts, counts, findClashes, haystack, isVisible, type Query } from "../../domain/templateView.ts";
import type { Template, UserData } from "../../types.ts";
import { TemplateCard, type CardActions } from "./TemplateCard.tsx";
import { Toolbar } from "./Toolbar.tsx";

type Props = CardActions & {
  /* null until saved data is first read. */
  templates: Template[] | null;
  user: UserData | null;
  /* Rows of the loaded PDF; 0 with no PDF. */
  rows: number;
};

function Notes({ templates, rows }: { templates: Template[] | null; rows: number }) {
  const formats: Record<string, number> = {};
  (templates || []).forEach((p) => { if (p.fechaSrc) formats[p.fechaSrc] = (formats[p.fechaSrc] || 0) + 1; });
  const keys = Object.keys(formats).sort((a, b) => formats[b]! - formats[a]!);
  return (
    <>
      <p className="tpl-note" id="tpl-note">
        {templates && (rows
          ? templates.length + " plantilla(s) en " + rows + " operaciones (algoritmo Drain sobre el texto de Observaciones; <*> = parte variable). Abre cada una, revisa los ejemplos y márcala."
          : templates.length + " plantilla(s) guardada(s) de sesiones anteriores. Carga un PDF para ver ejemplos y operaciones.")}
      </p>
      <p className="tpl-note" id="tpl-dates">
        {templates && (keys.length ? (
          <>
            Formatos de fecha en la descripción:{" "}
            {keys.map((k, i) => <Fragment key={k}>{i > 0 && " · "}<code>{DATE_FORMATS[k] || k}</code> ({formats[k]})</Fragment>)}
          </>
        ) : "Ninguna descripción trae fecha.")}
      </p>
    </>
  );
}

export function TemplatesPanel({ templates, user, rows, onReview, onConcept }: Props) {
  const [query, setQuery] = useState<Query>({ filter: "pending", q: "", concept: "", warning: "" });
  /* The open card, only valid for the list it was opened in. */
  const [opened, setOpened] = useState<{ list: Template[]; key: string } | null>(null);
  const openKey = opened && opened.list === templates ? opened.key : null;

  const clashes = useMemo(() => findClashes(templates || []), [templates]);
  const texts = useMemo(() => (templates || []).map(haystack), [templates]);
  const options = useMemo(() => (templates && user ? counts(templates, user) : null), [templates, user]);

  /* A selected concept or warning that no template has any more is dropped. */
  if (options) {
    if (query.concept && !options.concepts[query.concept]) setQuery({ ...query, concept: "" });
    else if (query.warning && query.warning !== "none" && !options.warnings[query.warning]) setQuery({ ...query, warning: "" });
  }

  let progress = "", list = null;
  if (templates && user) {
    const reviewed = templates.filter((p) => user.reviews[p.key]).length;
    const flagged = templates.filter((p) => user.reviews[p.key] === "mal").length;
    const visible = templates.map((p, i) => ({ p, i })).filter(({ p, i }) => isVisible(p, texts[i]!, query, user));
    progress = "Revisadas " + reviewed + " de " + templates.length + (flagged ? " · " + flagged + " por corregir" : "") +
      " · mostrando " + visible.length;
    list = visible.length ? visible.map(({ p, i }) => (
      <TemplateCard key={p.key} p={p} user={user} total={rows || 1}
        conflicts={conflicts(p, clashes[i]!.map((j) => templates[j]!), user)}
        open={openKey === p.key}
        onToggle={(open) => setOpened((now) => {
          if (open) return { list: templates, key: p.key };
          return now && now.key === p.key ? null : now;
        })}
        onReview={(key, status) => {
          /* A card closes after being marked. */
          setOpened((now) => (now && now.key === key ? null : now));
          onReview(key, status);
        }}
        onConcept={onConcept} />
    )) : <p className="empty">No hay plantillas con este filtro o búsqueda.</p>;
  }

  return (
    <>
      <Notes templates={templates} rows={rows} />
      <p className="tpl-note"><mark className="m-con">concepto</mark> texto que decide el concepto · <mark className="m-fec">fecha</mark> texto de donde se toma la fecha · <mark className="m-com">comercio</mark> texto de donde se extrae el comercio · <span className="m-alt-any">subrayado punteado</span> otras fechas, u otros conceptos distintos, que no se usan (según el primer ejemplo de cada plantilla)</p>
      <Toolbar query={query} onChange={(change) => setQuery((now) => ({ ...now, ...change }))} options={options} progress={progress} />
      <div id="tpl-list">{list}</div>
    </>
  );
}
