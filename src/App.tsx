import { useRef, useState } from "react";
import { AliasDialog } from "./features/aliases/AliasDialog.tsx";
import { useAliasDialog } from "./features/aliases/useAliasDialog.ts";
import { DownloadButton } from "./features/summary/DownloadButton.tsx";
import { SummaryPanel } from "./features/summary/SummaryPanel.tsx";
import { TemplatesPanel } from "./features/templates/TemplatesPanel.tsx";
import { DropZone } from "./features/upload/DropZone.tsx";
import { StatusBar } from "./features/upload/StatusBar.tsx";
import { errorMessage, useStatement } from "./features/upload/useStatement.ts";
import { HowItReads } from "./HowItReads.tsx";
import type { Repository } from "./storage/repository.ts";

const TABS = [["summary", "Resumen"], ["templates", "Plantillas"]] as const;
type Tab = (typeof TABS)[number][0];

export function App({ repo }: { repo: Repository }) {
  const [tab, setTab] = useState<Tab>("summary");
  const fileInput = useRef<HTMLInputElement>(null);
  const aliases = useAliasDialog();
  const st = useStatement(repo, aliases.ask);
  const loaded = st.data !== null;

  function reset() {
    fileInput.current!.value = "";
    st.reset();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="wrap">
      <header className="masthead">
        <div className="eyebrow">Banca Remota · PDF → XLSX</div>
        <h1>Estado de cuenta a Excel</h1>
        <p className="lede">Carga el PDF mensual del estado de cuenta y descarga una hoja de cálculo con fecha, descripción, débito, crédito y el saldo calculado fila a fila. Todo ocurre en tu navegador —el PDF no se sube a ningún servidor— y funciona sin conexión.</p>
      </header>

      <DropZone inputRef={fileInput} onFile={st.load} />

      <div className="actions">
        <DownloadButton data={st.data} enabled={st.canDownload}
          onError={(e) => st.setError("No se pudo generar el Excel: " + errorMessage(e))} />
        <button className="btn ghost" id="reset" hidden={!loaded} onClick={reset}>Cargar otro PDF</button>
        <span className="hint" id="dlhint">{loaded ? "" : "Carga tu PDF para exportar."}</span>
      </div>

      <StatusBar status={st.status} error={st.error} />

      <section className="result" id="result">
        <div className="sample-note" id="sample-note" hidden={loaded}>Carga tu PDF para ver tus datos</div>

        <div className="tabs" role="tablist">
          {TABS.map(([name, label]) => (
            <button className="tab" role="tab" key={name} id={"tab-" + name} aria-controls={"panel-" + name}
              aria-selected={tab === name} onClick={() => setTab(name)}>{label}</button>
          ))}
        </div>

        {/* Both panels stay mounted: switching tabs keeps their content. */}
        <div id="panel-summary" role="tabpanel" aria-labelledby="tab-summary" hidden={tab !== "summary"}>
          <SummaryPanel data={st.data} />
        </div>

        <div id="panel-templates" role="tabpanel" aria-labelledby="tab-templates" hidden={tab !== "templates"}>
          <TemplatesPanel templates={st.templates} user={st.user} rows={st.data ? st.data.rows.length : 0}
            onReview={st.review} onConcept={st.chooseConcept} />
        </div>
      </section>

      <HowItReads />

      <AliasDialog request={aliases.request} />
    </div>
  );
}
