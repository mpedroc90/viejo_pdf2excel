# Manual checklist

Run it on the site before and after a change that could affect behavior. The current site is the baseline: every item must behave the same.

Use a real statement locally only; never commit it. A preview deploy shares the production origin, so back up the five `pdf2excel.*` `localStorage` keys before testing one.

Start with no saved data (a private window), with the browser console and network tab open.

## Load a PDF

- [ ] The page opens with «Carga tu PDF para ver tus datos», «Descargar Excel» disabled and no console errors.
- [ ] Choosing a file with the picker loads it. Dropping a file on the drop area does too.
- [ ] A file that is not a PDF shows «Ese archivo no es un PDF.».
- [ ] No request goes to another host at any point.

## Alias dialog

- [ ] A PDF with unknown merchants opens «Comercios sin identificar», with the operation count of each.
- [ ] «Guardar» with a merchant chosen renames it in the summary.
- [ ] Loading the same PDF again does not ask about merchants already linked or ignored.
- [ ] «Ahora no» (with no saved data) ignores them all.

## Summary tab

- [ ] Account, period, pages and operation count match the PDF.
- [ ] Opening balance, credits, debits and closing balance match the PDF.
- [ ] The balance check is green (or lists the rows that do not match).
- [ ] The three charts and the two tables are drawn.

## Templates tab

- [ ] Both tabs switch and keep their content.
- [ ] The filter chips (Todas, Pendientes, Con avisos, Marcadas para corregir, Correctas) change the list.
- [ ] The concept and warning selectors filter the list.
- [ ] Search matches template and example text, ignoring accents.
- [ ] Only one card is open at a time.
- [ ] Choosing another concept on a pending template, then «Aceptar», changes the summary.
- [ ] «Corregir» marks the template and restores the rule-based concept.
- [ ] «Quitar marca» returns it to pending.

## Download

- [ ] «Descargar Excel» saves a file named after the account and period.
- [ ] It has the sheets «Movimientos» and «Resumen», with the chosen concepts.
- [ ] «Diferencia» is 0 on every row.

## Reload without a PDF

- [ ] After reloading the page, the Templates tab lists the saved templates with their marks, concepts and examples.
- [ ] «Cargar otro PDF» returns to that same view.
- [ ] Loading the PDF again restores marks and concepts.
