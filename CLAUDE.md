# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What it is

Browser-only converter from a "Banca Remota" bank statement PDF to `.xlsx`. Static site on GitHub Pages: React and strict TypeScript, built with Vite (pnpm, Vitest, React Testing Library); no linter. Tests in `.js` are not type-checked. The PDF never leaves the browser and the page makes no external requests; keep it that way. React, pdf.js and ExcelJS come from npm at pinned versions and are bundled into the initial load (no lazy chunks: there is no service worker, so they could fail offline).

Write new code in English: identifiers, file names, comments, test titles. UI text, PDF-matched strings and saved data stay Spanish. Property names inside saved data (`concepto`, `fecha`, `comercio`, `ejemplos`, `marcas`, …) also stay Spanish: renaming one breaks what users already saved.

## Commands

```sh
pnpm install
pnpm dev            # dev server
pnpm typecheck      # tsc --noEmit; CI runs it
pnpm test           # Vitest, tests/; CI runs it on every PR
pnpm build          # dist/; CI runs it too
pnpm preview        # serve dist/
```

Imports name the real file (`./classify.ts`). Central types are in `src/types.ts`. Component tests are in `tests/ui/` (jsdom). To check a pure module without a browser:

```sh
node --input-type=module -e 'import { fields } from "./src/domain/classify.ts"; console.log(fields("COMISION POR TRANSFERENCIA", "DB"))'
```

## Architecture

Layering, one direction only: `config/util → domain → pdf · excel · storage → features → App → main`. Only `features/`, `App.tsx` and `main.tsx` touch the DOM; only `storage/localStorage.ts` touches `localStorage`. `domain/` stays pure. Saved data is one `UserData` object behind the async `Repository` interface (`storage/repository.ts`); `main.tsx` creates it and passes it to `App`, and `domain/` functions return the parts that changed.

**Main flow** (`features/upload/loadStatement.ts`): `pdf/parser.ts` rebuilds the six statement columns from text coordinates → `domain/statement.ts` builds rows, running balance and mismatches, using `domain/classify.ts` to read each *Observaciones* text → merchant alias prompt (`domain/aliases.ts`) → templates, inheritance, saved examples → on download, `excel/workbook.ts`.

**State** is in `features/upload/useStatement.ts` (`useReducer`): statement, templates and user data. Rows with chosen concepts, summary, conflicts and the filtered list are derived, never stored. `loadStatement` writes storage, so it runs only from the load event handler, never during render or in an effect (StrictMode runs those twice). No `dangerouslySetInnerHTML`.

**Business rules** are in `config.ts` (known merchants, concept regexes). Rule order in `CONCEPT_RULES` decides the match; `CONCEPT_ORDER` is only display order. Date patterns are in `PATTERNS` in `classify.ts`, also ordered by priority. The PDF cuts words mid-way and drops the `ñ`, so regexes tolerate stray spaces. A description date in a different month than the row date makes the operation *Tránsito*: the concept gets the `Tránsito · ` prefix.

**Templates** (tab "Plantillas") span several files:

- `domain/drain.ts` clusters *Observaciones* texts into templates (Drain algorithm plus a merge pass). The space-joined template string, with `<*>` wildcards, is the **key** for everything stored.
- Reviews (ok / mal), the chosen concept per DB/CR and examples (sample rows, to show templates with no PDF loaded) are all keyed by that string; `domain/marks.ts` changes them.
- Because Drain generalizes differently per PDF, `domain/inheritance.ts` moves marks from saved templates to similar new ones and returns the warnings to add (`withWarnings`). In `loadStatement()` it must run before `saveExamples`, which gets the data with the inheritance patch applied.
- `domain/concepts.ts` overrides rule-based concepts only for templates marked "ok"; the original stays in `row.autoConcept`. It returns new rows; `useStatement` derives `data` with them, which both the on-screen summary and the Excel export read.

Changing tokenization or masking in `drain.ts` changes template keys, which affects the marks users already saved.

**Excel**: `excel/summarySheet.ts` writes formulas that point into the `Movimientos` sheet, with precomputed results. Moving or adding columns in `transactionsSheet.ts` means updating those formulas. Saldo and Diferencia are formulas too; Diferencia must be 0 on every row.

## Deploy

`.github/workflows/pages.yml`: a push to `main` publishes `main` and always has priority. Labeling a PR `deploy` publishes that PR's head to the live site; `remove-flag-deploy`, removing `deploy`, or closing the PR unmerged restores `main`.

The workflow runs `pnpm build` and publishes `dist/`, so the site only gets what Vite bundles from `index.html` (or what is in `public/`). Manual checks before a release are in `docs/manual-checklist.md`.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (`mpedroc90/viejo_pdf2excel`), managed with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at repo root. See `docs/agents/domain.md`.
