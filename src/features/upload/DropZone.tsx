import { useState, type DragEvent, type Ref } from "react";

export function DropZone({ inputRef, onFile }: {
  inputRef: Ref<HTMLInputElement>;
  onFile: (file: File | undefined) => void;
}) {
  const [over, setOver] = useState(false);

  function drag(inside: boolean) {
    return function (e: DragEvent) { e.preventDefault(); setOver(inside); };
  }

  return (
    <div className={over ? "drop over" : "drop"} id="drop"
      onDragEnter={drag(true)} onDragOver={drag(true)} onDragLeave={drag(false)}
      onDrop={(e) => { drag(false)(e); onFile(e.dataTransfer?.files?.[0]); }}>
      <input type="file" id="file" ref={inputRef} accept="application/pdf,.pdf"
        aria-label="Seleccionar PDF del estado de cuenta" onChange={(e) => onFile(e.target.files?.[0])} />
      <h2>Suelta aquí el PDF, o haz clic para elegirlo</h2>
      <p>Formato esperado: “Estado de Cuenta” de Banca Remota (columnas Fec.Contable · Ref.Origin · Observaciones · Oper · Importe · Saldo).</p>
    </div>
  );
}
