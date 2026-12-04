# Plan: migrate to React

## Goal

Move the app from vanilla JavaScript to **React + TypeScript + Vite**, with no change in behavior, and leave a clean seam for a future backend. A second goal is learning React, so each phase lists what it teaches.

**Out of scope:** backend, login, sync, visual redesign, new features. Choosing between Supabase and a custom backend happens after this migration.

## Rules for every phase

1. One pull request per phase. `main` stays deployable after each merge.
2. UI text stays in Spanish.
3. No external requests at runtime. The PDF never leaves the browser.
4. `localStorage` keys and formats do not change: `pdf2excel.alias`, `pdf2excel.ignorados`, `pdf2excel.revision`, `pdf2excel.conceptos`, `pdf2excel.ejemplos`.
5. No real bank statements in the repository. Test fixtures use invented data.
6. Do not mix refactors with behavior changes.

## Target stack

| Concern | Choice | Not used, and why |
|---|---|---|
| Package manager | pnpm | npm, Yarn |
| Build | Vite | Next.js: no server rendering needed |
| UI | React, function components and hooks | |
| Language | TypeScript, `strict` | |
| State | `useState`, `useReducer`, context | Redux, Zustand: one page, little shared state |
| Routing | None, two tabs held in state | Add React Router when login arrives |
| Styles | Existing `css/styles.css`, imported globally | CSS rewrite is a separate task |
| Tests | Vitest, React Testing Library | |
| Libraries | `pdfjs-dist`, `exceljs` from npm | `vendor/` is removed |

## Target structure

```
index.html
src/
  main.tsx
  App.tsx
  config.ts
  util.ts
  domain/        classify, statement, summary, drain, conceptos (no React, no DOM)
  pdf/           parser
  excel/         workbook, movimientos, resumen, styles
  storage/       repository interface + localStorage implementation
  features/
    upload/      DropZone, StatusBar, useStatement
    summary/     SummaryPanel, Tiles, BalanceCheck, SummaryTable, charts
    templates/   TemplatesPanel, TemplateCard, Example, Toolbar, useTemplates
    aliases/     AliasDialog
tests/
```

Dependency direction stays as today: `config/util → domain → pdf, excel, storage → features → App`.

## Phases

### Phase 0: Safety net (no framework yet)

The repository has no tests. Write them first, against the current JavaScript.

- Add `package.json` and Vitest as development tools only, installed with pnpm. The site still ships without a build.
- Pin the pnpm version in the `packageManager` field of `package.json`, commit `pnpm-lock.yaml`, and add `node_modules/` and `dist/` to `.gitignore`. Do not commit `package-lock.json` or `yarn.lock`.
- Add a CI workflow that runs `pnpm install --frozen-lockfile` and the tests on every pull request.
- Add tests that record current behavior:
  - `classify`, `statement`, `summary`, `drain`, `conceptos`
  - `storage/herencia` (inherit, conflict, new template, removal of replaced keys)
  - `pdf/parser`, fed with fake `getTextContent()` items
  - Excel output: build the workbook and snapshot cell values, formulas and formats
- Write a manual checklist: load PDF, alias dialog, both tabs, filters, search, accept and correct a template, choose a concept, download, reload without a PDF.
- Fix the pdf.js security issue below, as its own pull request.

> **Security:** pdf.js 3.11.174 is affected by CVE-2024-4367, which lets a crafted PDF run JavaScript in the page. Pass `isEvalSupported: false` to `getDocument()` in `js/pdf/parser.js` now. Upgrading to 4.2.67 or later is the lasting fix (phase 5).

**Done when:** tests pass in CI and the checklist passes on the current site.

### Phase 1: Vite and npm dependencies

- Add Vite with `base: "./"` so the site works under the GitHub Pages subpath.
- Replace `vendor/` scripts and `globalThis.pdfjsLib` / `globalThis.ExcelJS` with imports of `pdfjs-dist@3.11.174` and `exceljs@4.4.0`. Same versions, so only the packaging changes.
- Bundle the pdf.js worker locally (`?url` import).
- Keep both libraries in the initial load. There is no service worker, so lazy chunks could fail if the user goes offline after opening the page.
- Keep the library license notices in the build output.
- Update `.github/workflows/pages.yml` and `README.md`.

The workflow needs care. A pull request can run the new workflow while checking out an old `main` (restore), so the build must be conditional:

```yaml
# pnpm/action-setup reads the version from "packageManager", so it must be
# skipped when the checked-out ref has no Vite build.
- uses: pnpm/action-setup@v4
  if: hashFiles('vite.config.*') != ''
- uses: actions/setup-node@v4
  if: hashFiles('vite.config.*') != ''
  with:
    node-version: lts/*
    cache: pnpm
- name: Build site
  if: hashFiles('vite.config.*') != ''
  run: |
    pnpm install --frozen-lockfile
    pnpm build
    mv dist _site
- name: Stage static site
  if: hashFiles('vite.config.*') == ''
  run: |
    mkdir _site
    cp -R index.html css js vendor .nojekyll _site/
```

pnpm blocks dependency install scripts by default. If a package needs one (the bundler's native binary can), allow it explicitly with `pnpm approve-builds` and commit the result.

Extend the CI workflow from phase 0 with the build step (type check follows in phase 2).

**Done when:** the built site passes the checklist, and the Excel snapshot is unchanged.

**Learn:** modules, bundling, static assets.

### Phase 2: TypeScript for non-UI code

- Convert in order: `util`, `config`, `domain`, `storage`, `excel`, `pdf`. UI files stay JavaScript (`allowJs`).
- Define the central types: `RawTx`, `Row`, `Statement`, `Template`, `Example`, `Concept`, `Oper`, `ReviewState`.
- Make `aplicaConceptos` and `aplicaAlias` return new rows instead of mutating them. React detects changes by reference.
- Move the `avisos` additions made by `heredaPlantillas` into a returned value.

**Done when:** `tsc --noEmit` passes in strict mode and all tests pass.

**Learn:** TypeScript types, immutability.

### Phase 3: Storage interface

Put all persistence behind one interface, so a backend can replace it later without touching the UI.

```ts
interface Repository {
  load(): Promise<UserData>;               // aliases, ignored, reviews, concepts, examples
  save(patch: Partial<UserData>): Promise<void>;
}
```

- Implement `LocalStorageRepository` with the same keys and formats.
- Make `herencia` and alias logic pure functions over `UserData`. Only the repository touches `localStorage`.
- The interface is asynchronous from the start, because a backend will be.

**Done when:** data saved by the old version loads correctly, verified by a test with a stored sample.

### Phase 4: React UI

Build the new UI on one branch and switch `index.html` to it when complete. The UI is about 500 lines, so running both side by side is not worth it.

Order, simplest first:

| Step | Replaces | Learn |
|---|---|---|
| App shell, tabs | `showTab`, `index.html` markup | JSX, state, props |
| Upload and status | drop and file handlers in `main.js` | events, async state |
| Summary panel and charts | `render.js`, `charts.js` | lists, keys, derived data, `useMemo` |
| Download button | `download` in `main.js` | side effects in handlers |
| Alias dialog | `aliasDialog.js` | refs, `<dialog>`, controlled inputs |
| Templates tab | `plantillas.js` | `useReducer`, custom hooks, memoization |

Points where a direct translation would break behavior:

- **Run inheritance once per loaded PDF, in the load handler.** `heredaPlantillas` and `guardaEjemplos` write storage. Calling them during render or in an effect would run them twice in StrictMode, and the second run loses the `heredada` and `nueva` warnings.
- **Keep the order:** alias dialog, build templates, inherit, save examples, apply concepts.
- **Derive, do not store.** Rows with applied concepts, summary, template conflicts and filtered list are computed from statement plus user data.
- **Key template cards by `p.plantilla`,** not by array index.
- **Only one card open at a time,** and a card closes after being marked.
- **Buttons inside `<summary>`** must not open or close the card.
- **No `dangerouslySetInnerHTML`.** Highlighting (`resalta`, `plantillaHtml`) becomes `<mark>` elements, and the three copies of `esc` disappear.
- **Reset** returns to the saved-templates view without a PDF.

Add component tests for the templates tab and the alias dialog.

**Done when:** tests and checklist pass, and `js/`, `vendor/` and the vanilla branch of the workflow's stage step are removed. Remove that branch only after `main` has the Vite build.

### Phase 5: Cleanup

- Upgrade `pdfjs-dist` past 4.2.67 and re-run parser tests with real statements locally.
- Add ESLint with the React hooks rules.
- Update `README.md`: structure, local development, deploy.
- Add an error boundary around the app.

### Phase 6: Deploy to Cloudflare Workers

Serve the built site as a static-assets-only Worker: no server code, so the PDF still never leaves the browser. This replaces GitHub Pages.

**Manual setup (needs a person):** create the Cloudflare account, create an API token that can edit Workers, and add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub Actions secrets.

**Saved data does not follow the app.** `localStorage` belongs to one origin, so the new address starts empty. Before switching, add a way to export the five `pdf2excel.*` keys to a file and import it on the new site. This is the one exception to "no new features": ship it as its own pull request, to GitHub Pages first.

- Add `wrangler` as a development dependency and a `wrangler.jsonc`:

```jsonc
{
  "name": "pdf2excel",
  "compatibility_date": "<date of the phase>",
  "assets": { "directory": "./dist" }
}
```

- Replace `.github/workflows/pages.yml` with a workflow that builds and runs `wrangler deploy` on every push to `main`.
- Previews: on a pull request labeled `deploy`, run `wrangler versions upload`, which gives the version its own URL without touching production. The `remove-flag-deploy` label and the restore logic are no longer needed. Pull requests from forks get no secrets, so they get no preview.
- Keep Cloudflare Web Analytics and any other script injection off (rule 3).
- Once data is moved and the checklist passes on the Worker, disable GitHub Pages, delete `.nojekyll` and update `README.md`.

**Done when:** a push to `main` deploys the Worker, a labeled pull request gets a preview URL, exported data imports correctly, and the checklist passes on the new address.

**Learn:** edge hosting, deployment secrets, web origins.

## Risks

| Risk | Mitigation |
|---|---|
| Preview deploys share the production origin, so they read and **modify real saved data** | Back up the five `localStorage` keys before testing a preview, or test locally with a copy |
| Excel output changes unnoticed | Snapshot tests from phase 0 |
| Saved reviews are lost or deleted by inheritance | Unchanged keys, compatibility test, `herencia` tests |
| Parser breaks on library upgrade | Upgrade last, on its own |
| Templates list gets slow | `React.memo` on cards, measure first |
| Saved data is left behind on the old address | Export and import before switching (phase 6) |

## After the migration: backend

Decide with these questions: is it only sync across devices, do users share templates, is any processing done on the server? Sync and login point to Supabase, as a second `Repository` implementation.

Before any upload, note that template keys and saved examples contain statement text, which may include names and account or card numbers. Decide what is masked or kept local, and enable Row Level Security on every table.
