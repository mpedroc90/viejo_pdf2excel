# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What it is

Browser-only converter from a "Banca Remota" bank statement PDF to `.xlsx`. Static site on GitHub Pages, built with Vite (pnpm, Vitest); no linter. The PDF never leaves the browser and the page makes no external requests; keep it that way. pdf.js and ExcelJS come from npm at pinned versions and are bundled into the initial load (no lazy chunks: there is no service worker, so they could fail offline).

Write new code in English: identifiers, file names, comments, test titles. UI text, PDF-matched strings and saved data stay Spanish. Property names inside saved data (`concepto`, `fecha`, `comercio`, `ejemplos`, `marcas`, …) also stay Spanish: renaming one breaks what users already saved.

## Commands

```sh
pnpm install
pnpm dev            # dev server
pnpm test           # Vitest, tests/; CI runs it on every PR
pnpm build          # dist/; CI runs it too
pnpm preview        # serve dist/
```

To check a pure module without a browser:

```sh
node --input-type=module -e 'import { fields } from "./js/domain/classify.js"; console.log(fields("COMISION POR TRANSFERENCIA", "DB"))'
```

## Architecture

Layering, one direction only: `config/util → domain → pdf · excel · storage → ui → main`. Only `ui/` and `main.js` touch the DOM; only `storage/` touches `localStorage`. `domain/` stays pure.

**Main flow** (`main.js`): `pdf/parser.js` rebuilds the six statement columns from text coordinates → `domain/statement.js` builds rows, running balance and mismatches, using `domain/classify.js` to read each *Observaciones* text → merchant alias prompt (`storage/aliases.js`) → `ui/render.js` → on download, `excel/workbook.js`.

**Business rules** are in `config.js` (known merchants, concept regexes). Rule order in `CONCEPT_RULES` decides the match; `CONCEPT_ORDER` is only display order. Date patterns are in `PATTERNS` in `classify.js`, also ordered by priority. The PDF cuts words mid-way and drops the `ñ`, so regexes tolerate stray spaces. A description date in a different month than the row date makes the operation *Tránsito*: the concept gets the `Tránsito · ` prefix.

**Templates** (tab "Plantillas") span several files:

- `domain/drain.js` clusters *Observaciones* texts into templates (Drain algorithm plus a merge pass). The space-joined template string, with `<*>` wildcards, is the **key** for everything stored.
- `storage/reviews.js` (ok / mal), `storage/concepts.js` (chosen concept per DB/CR) and `storage/examples.js` (sample rows, to show templates with no PDF loaded) are all keyed by that string.
- Because Drain generalizes differently per PDF, `storage/inheritance.js` moves marks from saved templates to similar new ones. In `render()` it must run before `saveExamples`.
- `domain/concepts.js` overrides rule-based concepts only for templates marked "ok"; the original stays in `row.autoConcept`. It mutates `data.rows`, which both the on-screen summary and the Excel export read.

Changing tokenization or masking in `drain.js` changes template keys, which affects the marks users already saved.

**Excel**: `excel/summarySheet.js` writes formulas that point into the `Movimientos` sheet, with precomputed results. Moving or adding columns in `transactionsSheet.js` means updating those formulas. Saldo and Diferencia are formulas too; Diferencia must be 0 on every row.

## Deploy

`.github/workflows/pages.yml`: a push to `main` publishes `main` and always has priority. Labeling a PR `deploy` publishes that PR's head to the live site; `remove-flag-deploy`, removing `deploy`, or closing the PR unmerged restores `main`.

The workflow runs `pnpm build` and publishes `dist/`, so the site only gets what Vite bundles from `index.html` (or what is in `public/`). A ref without `vite.config.*` is published by copying its files. Manual checks before a release are in `docs/manual-checklist.md`.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (`mpedroc90/viejo_pdf2excel`), managed with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at repo root. See `docs/agents/domain.md`.
