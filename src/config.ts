/* Business rules: known merchants and Summary concepts.
   Edit here to add merchants or concepts. */

import type { BaseConcept, Concept, Oper } from "./types.ts";

export const MERCHANTS: Record<string, string> = {
  '4235584': "Tienda La Tuya",
  '4235585': "Tienda Merkhogar",
  '4235586': "Tienda Bx3",
  '4235587': "Mercado 5ta y C",
  '6333080': "Tienda Componente",
  '6333081': "El Paraíso",
  '6331632': "Multi Axess"
};

export function merchantLabel(k: string) { return k + " - " + MERCHANTS[k]; }

/* Concepts: the Summary opens one row per merchant × concept pair.
   Order matters, the first match wins. "oper" (optional) limits the
   concept to that direction: DB = debit, CR = credit. If the direction does not fit, the rule is skipped. */
export var CONCEPT_RULES: { re: RegExp; cat: BaseConcept; oper?: Oper }[] = [
  { re: /TRANSFERENCIA\s*AUTOMATICA|TRANSF\.?\s*AUTOMATICA/i, cat: "Transferencia automática" },
  /* DB: COBRO POR COMISION A COMERCIO (BPA) | Cobro de Comision por Transferencia | COMISION POR ACREDITACION DE NOMINA.
     In CR, "COMI:" / "Comisiones:" is only data inside payments, hence the limit to DB. */
  { re: /COMISION/i, cat: "Comisión", oper: "DB" },
  /* BONIFICACION A COMERCIO (BPA and BANMET) | BONIF A COMERCIO (BANDEC). Does not match "Importe a bonificar", which appears inside normal payments. */
  { re: /BONIFICACION|BONIF\s+A\s+COMERCIO/i, cat: "Bonificación", oper: "CR" },
  { re: /NOMINA/i, cat: "Nómina" },
  { re: /PAGO\s+DE\s+SERVICIO|DET\s*PAGO/i, cat: "Pago recibido" }
];
/* Display order within each merchant (different from the matching order). */
export var CONCEPT_ORDER: BaseConcept[] = ["Pago recibido", "Comisión", "Transferencia automática", "Bonificación", "Nómina", "Otro"];
/* Tránsito is a group: the row keeps its concept with the "Tránsito · " prefix. */
export const TRANSIT = "Tránsito · ";
export function transitConcept(c: BaseConcept): Concept { return `${TRANSIT}${c}`; }
export var TRANSIT_CONCEPTS = CONCEPT_ORDER.map(transitConcept);
export var ALL_CONCEPTS: Concept[] = (CONCEPT_ORDER as Concept[]).concat(TRANSIT_CONCEPTS);
