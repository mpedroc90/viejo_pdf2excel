/* Modal to link unknown PDF merchants to a known one. */
import { useEffect, useRef, useState } from "react";
import { MERCHANTS, merchantLabel } from "../../config.ts";
import type { AliasRequest } from "./useAliasDialog.ts";

function AliasForm({ request, close }: { request: AliasRequest; close: (returnValue: "ok" | "skip") => void }) {
  const [codes, setCodes] = useState(() => request.pending.map(() => ""));
  return (
    <form id="alias-form" onSubmit={(e) => {
      e.preventDefault();
      request.resolve(codes);
      close("ok");
    }}>
      <h2 id="alias-title">Comercios sin identificar</h2>
      <p>Estos comercios del PDF no coinciden con ninguno conocido. Elige a cuál corresponde cada uno; lo que dejes en «Ignorar» no se volverá a preguntar.</p>
      <div className="alias-list" id="alias-list">
        {request.pending.map((p, i) => (
          <label className="alias-row" key={p.key}>
            <div className="name">{p.name}<small>{p.n + (p.n === 1 ? " op." : " ops.")}</small></div>
            <select value={codes[i]} onChange={(e) => {
              const code = e.target.value;
              setCodes((now) => now.map((c, j) => (j === i ? code : c)));
            }}>
              <option value="">Ignorar — no volver a preguntar</option>
              {Object.keys(MERCHANTS).map((k) => <option value={k} key={k}>{merchantLabel(k)}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="alias-actions">
        <button className="btn ghost" type="button" id="alias-skip" onClick={() => close("skip")}>Ahora no</button>
        <button className="btn" type="submit">Guardar</button>
      </div>
    </form>
  );
}

/* Closing it any way other than "Guardar" ignores all the pending names. */
export function AliasDialog({ request }: { request: AliasRequest | null }) {
  const dialog = useRef<HTMLDialogElement>(null);

  /* No cleanup that closes: under StrictMode its "close" event would answer the request. */
  useEffect(function () {
    const dlg = dialog.current!;
    if (request && !dlg.open) dlg.showModal();
  }, [request]);

  return (
    <dialog className="alias" id="alias-dlg" aria-labelledby="alias-title" ref={dialog} onClose={() => request?.resolve(null)}>
      {request && <AliasForm key={request.id} request={request} close={(value) => dialog.current!.close(value)} />}
    </dialog>
  );
}
