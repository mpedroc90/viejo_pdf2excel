import { useState } from "react";
import { buildWorkbook, fileName } from "../../excel/workbook.ts";
import type { Statement } from "../../types.ts";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function DownloadButton({ data, enabled, onError }: {
  data: Statement | null;
  enabled: boolean;
  onError: (error: unknown) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    if (!data) return;
    setBusy(true);
    try {
      const buf = await buildWorkbook(data).xlsx.writeBuffer();
      saveBlob(new Blob([buf], { type: XLSX }), fileName(data.meta));
    } catch (e) {
      onError(e);
    }
    setBusy(false);
  }

  return (
    <button className="btn big" id="dl" disabled={!enabled || busy} onClick={download}>
      {busy ? "Generando…" : "Descargar Excel"}
    </button>
  );
}
