/* Central types. Property names that end up in saved data stay in Spanish. */

/* Direction of an operation: debit or credit. */
export type Oper = "DB" | "CR";

export type BaseConcept =
  "Pago recibido" | "Comisión" | "Transferencia automática" | "Bonificación" | "Nómina" | "Otro";
/* A concept, plain or in the Tránsito group. */
export type Concept = BaseConcept | `Tránsito · ${BaseConcept}`;

/* One operation as it comes out of the PDF: each column is the list of its printed fragments. */
export interface RawTx {
  page: number;
  date: string;
  ref: string[];
  obs: string[];
  /* "DB" | "CR" as printed; empty on the opening balance line. */
  oper: string;
  amount: string[];
  balance: string[];
}

/* What is read from an "Observaciones" text. */
export interface Fields {
  desc: string;
  merchant: string;
  pdfMerchant: string;
  fixedMerchant: boolean;
  concept: BaseConcept;
  obs: string;
}

export interface Row extends Omit<Fields, "concept"> {
  /* May carry the Tránsito prefix. */
  concept: Concept;
  date: string;
  ref: string;
  debit: number | null;
  credit: number | null;
  bankBalance: number | null;
  calcBalance: number;
  diff: number;
  page: number;
  /* Rule-based concept, kept once chosen concepts are applied. */
  autoConcept?: Concept;
}

export interface Meta {
  account?: string;
  period?: string;
  pages?: number;
  date?: string;
}

export interface Statement {
  rows: Row[];
  meta: Meta;
  opening: number;
  closing: number;
  mismatches: number;
  totalCredit: number;
  totalDebit: number;
}

/* Highlight class of a span of text: "con", "fec", "com", "alt-fec" or "alt-con". */
export type Mark = "con" | "fec" | "com" | "alt-fec" | "alt-con";

export interface Span {
  s: number;
  e: number;
  c: Mark;
}

/* A date or concept seen in the text but not used. */
export interface Alternative {
  tipo: "fec" | "con";
  texto: string;
  src: string;
  valor: string;
  dif: boolean;
  nota: string;
}

/* One row of a template, with what was extracted from it. Saved in pdf2excel.ejemplos. */
export interface Example {
  texto: string;
  spans: Span[];
  alt: Alternative[];
  fechaFila: string;
  concepto: BaseConcept;
  conceptoTxt: string;
  fechaTxt: string;
  fechaSrc: string;
  fecha: string;
  comercio: string;
  comercioTxt: string;
  comercioSrc: string;
}

export type Warning =
  "sin-concepto" | "sin-fecha" | "sin-comercio" | "mixto" | "alt-fec" | "alt-con" |
  "nueva" | "heredada" | "conflicto-herencia";

export interface Template {
  /* The tokens joined by spaces: the key of everything saved about the template. */
  key: string;
  tokens: string[];
  /* Per token: it covers one or more words. Missing on templates known only from saved data. */
  multi?: boolean[];
  marcas: Mark[][];
  n: number;
  cr: number;
  db: number;
  concept: BaseConcept | "";
  /* Indexes into the statement rows. */
  ids: number[];
  /* Rule-based concept per direction ("" with no rows in that direction). */
  auto: Record<Oper, BaseConcept | "">;
  fechaSrc: string;
  comercioSrc: string;
  sample: string;
  ejemplos: Example[];
  warnings: Warning[];
  savedOnly?: boolean;
}

/* Human review of a template. */
export type ReviewState = "ok" | "mal";

/* Saved in pdf2excel.alias, by normalised PDF name. */
export type Aliases = Record<string, { codigo: string; comercio: string; pdf: string }>;
/* Template key -> human review. */
export type Reviews = Record<string, ReviewState>;
/* Chosen concept per template and direction. */
export type ChosenConcepts = Record<string, Partial<Record<Oper, BaseConcept>>>;
/* What is saved of a template, to show it with no PDF loaded. */
export type SavedExamples = Pick<Template, "ejemplos" | "marcas" | "fechaSrc" | "comercioSrc">;

/* Everything the app remembers between sessions. */
export interface UserData {
  aliases: Aliases;
  /* Normalised PDF names not to ask about again. */
  ignored: string[];
  reviews: Reviews;
  concepts: ChosenConcepts;
  /* Template key -> its saved examples. */
  examples: Record<string, SavedExamples>;
}
