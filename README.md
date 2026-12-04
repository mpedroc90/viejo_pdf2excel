# Estado de cuenta a Excel

Convierte el PDF "Estado de Cuenta" de Banca Remota en un `.xlsx`. Todo corre en el navegador; el PDF no sale de la máquina. Sitio estático para GitHub Pages, construido con Vite.

## Correr en local

Necesita Node (LTS) y pnpm (versión fijada en `packageManager`).

```sh
pnpm install
pnpm dev       # servidor de desarrollo con recarga
pnpm typecheck # comprueba los tipos
pnpm test      # Vitest
pnpm build     # genera el sitio en dist/
pnpm preview   # sirve dist/ para probarlo tal como se publica
```

Antes de publicar un cambio, pasar la [lista de comprobación manual](docs/manual-checklist.md).

## Estructura

```
index.html              punto de montaje
css/styles.css          estilos (tema claro/oscuro)
vite.config.js          build: React, rutas relativas, avisos de licencia
tsconfig.json           TypeScript estricto
src/
  main.tsx              entrada: monta la aplicación y elige dónde se guardan los datos
  App.tsx               pestañas y armado de la página
  HowItReads.tsx        texto «Cómo interpreta el PDF»
  types.ts              tipos centrales
  config.ts             comercios conocidos y conceptos   ← editar aquí
  util.ts               formato de números, texto
  domain/
    classify.ts         concepto, comercio, descripción y tránsito de cada operación
    statement.ts        filas, saldos calculados, totales, comprobación
    summary.ts          agregados por concepto y comercio
    drain.ts            plantillas de los textos de Observaciones
    concepts.ts         concepto elegido por plantilla
    aliases.ts          alias de comercios
    marks.ts            revisión, concepto elegido y ejemplos de cada plantilla
    inheritance.ts      herencia de marcas entre plantillas
    templateView.ts     filtros, búsqueda, conflictos y resaltado de la pestaña Plantillas
  pdf/parser.ts         lectura del PDF con pdf.js (columnas por coordenadas)
  storage/
    repository.ts       interfaz de los datos guardados
    localStorage.ts     su implementación en localStorage
  excel/
    workbook.ts         arma el libro y el nombre del archivo
    transactionsSheet.ts  hoja Movimientos
    summarySheet.ts     hoja Resumen
    styles.ts           colores y formatos compartidos
  features/
    upload/             zona de carga, estado y flujo de carga del PDF
    summary/            pestaña Resumen, gráficos y descarga
    aliases/            modal de comercios sin identificar
    templates/          pestaña Plantillas
```

Dependencias en un solo sentido: `config/util → domain → pdf · excel · storage → features → App → main`.
Solo `features/`, `App.tsx` y `main.tsx` tocan el DOM; solo `storage/localStorage.ts` toca `localStorage`.

## Despliegue

GitHub Pages se publica con `.github/workflows/pages.yml`, que ejecuta `pnpm build` y sube `dist/`.

React (MIT), pdf.js 3.11.174 (Apache-2.0) y ExcelJS 4.4.0 (MIT) vienen de npm y van dentro del bundle; sus licencias quedan en `dist/licenses.md`.


- Push / merge a `main` → publica `main` (siempre tiene prioridad).
- Etiqueta `deploy` en un PR → publica la rama del PR en vez de `main`; cada commit nuevo al PR se vuelve a publicar.
- Etiqueta `remove-flag-deploy` (o quitar `deploy`, o cerrar el PR sin merge) → vuelve a publicar `main` y limpia las etiquetas.
