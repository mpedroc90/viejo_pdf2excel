/* Everything that happens when a PDF is loaded. It writes storage, so it must run once per PDF:
   call it from an event handler, never during render or in an effect. */
import { openPdf, parseDoc } from "../../pdf/parser.ts";
import { applyAliases, saveChoice, unmatchedMerchants, type PendingMerchant } from "../../domain/aliases.ts";
import { buildTemplates } from "../../domain/drain.ts";
import { saveExamples } from "../../domain/marks.ts";
import { inheritTemplates, withWarnings } from "../../domain/inheritance.ts";
import { update, type Repository } from "../../storage/repository.ts";
import type { Row, Statement, Template, UserData } from "../../types.ts";

/* Resolves with the code chosen per pending name, with null if closed without saving,
   or with undefined if the user could not be asked. */
export type AskAliases = (pending: PendingMerchant[]) => Promise<string[] | null | undefined>;

export interface Loaded {
  /* Rows with aliases applied and rule-based concepts. */
  statement: Statement;
  templates: Template[];
  user: UserData;
}

/* The order matters: alias dialog, build templates, inherit, save examples.
   Concepts are applied afterwards, as derived data. */
export async function loadStatement(
  file: File, repo: Repository, askAliases: AskAliases, onStatus: (message: string) => void
): Promise<Loaded> {
  const pdf = await openPdf(await file.arrayBuffer());
  const parsed = await parseDoc(pdf, (p, n) => onStatus("Procesando página " + p + " de " + n + "…"));
  onStatus("");

  let user = await repo.load();
  const pending = unmatchedMerchants(parsed, user);
  if (pending.length) {
    const codes = await askAliases(pending);
    if (codes !== undefined) user = await update(repo, (now) => saveChoice(now, pending, codes));
  }
  const statement = applyAliases<Row, Statement>(parsed, user);

  const found = buildTemplates(statement.rows);
  let templates = found;
  /* Inheritance goes first: it reads the examples saved before this PDF. */
  user = await update(repo, function (saved) {
    const inherited = inheritTemplates(saved, found);
    templates = withWarnings(found, inherited.warnings);
    return { ...inherited.patch, ...saveExamples({ ...saved, ...inherited.patch }, templates) };
  });
  return { statement: statement, templates: templates, user: user };
}
