import type { Warning } from "../../types.ts";

/* In the order the warning selector lists them. */
export const WARNINGS: Record<Warning, string> = {
  "sin-concepto": "Sin concepto (queda «Otro»)",
  "sin-fecha": "Sin fecha en la descripción",
  "sin-comercio": "Sin comercio",
  "mixto": "Filas con conceptos distintos",
  "alt-fec": "Hay otra fecha distinta en el texto",
  "alt-con": "Casan otros conceptos distintos",
  "nueva": "Plantilla nueva (no está en las guardadas)",
  "heredada": "Recibió la marca de una plantilla guardada parecida",
  "conflicto-herencia": "Heredó marcas o conceptos distintos de plantillas guardadas: revísala"
};
