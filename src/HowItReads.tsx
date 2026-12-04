export function HowItReads() {
  return (
    <details className="how">
      <summary>Cómo interpreta el PDF</summary>
      <ul>
        <li>Lee cada página por coordenadas y reconstruye las seis columnas del extracto, incluyendo el texto de <i>Observaciones</i> que se parte en varias líneas.</li>
        <li>El PDF trae un solo importe con indicador <code>CR</code> / <code>DB</code>: <code>CR</code> va a <b>Crédito</b> y <code>DB</code> a <b>Débito</b>.</li>
        <li>La fecha sólo se imprime cuando cambia; se arrastra hacia las filas siguientes.</li>
        <li>De <i>Observaciones</i> extrae el concepto (<code>DET PAGO</code>), el comercio (<code>DATOS BENEFI COMERCIO</code>) y la tarjeta; el texto íntegro queda en la última columna del Excel.</li>
        <li>Si la fecha de la descripción (<code>FECHA:</code>, <code>FECHA CONTABLE:</code> o <code>FECHA PAGO</code>) cae en otro mes que la fecha de la fila, la operación es de <b>Tránsito</b>: conserva su concepto con el prefijo <code>{"Tránsito · "}</code> (p. ej. <code>Tránsito · Pago recibido</code>).</li>
        <li>El saldo del Excel es una <b>fórmula</b> (<code>saldo anterior − débito + crédito</code>) y se compara con el saldo impreso: la columna <i>Diferencia</i> debe dar 0 en todas las filas.</li>
        <li>Si un comercio del PDF no está en la lista conocida, se pregunta una sola vez a cuál corresponde (o si se ignora). La elección se guarda en este navegador.</li>
      </ul>
    </details>
  );
}
