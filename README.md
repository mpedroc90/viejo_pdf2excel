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
index.html              markup
css/styles.css          estilos (tema claro/oscuro)
vite.config.js          build: rutas relativas, avisos de licencia
tsconfig.json           TypeScript estricto (la interfaz sigue en JavaScript)
js/
  main.js               entrada: eventos, flujo cargar PDF → alias → render → descargar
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
  pdf/parser.ts         lectura del PDF con pdf.js (columnas por coordenadas)
  storage/
    repository.ts       interfaz de los datos guardados
    localStorage.ts     su implementación en localStorage
  excel/
    workbook.ts         arma el libro y el nombre del archivo
    transactionsSheet.ts  hoja Movimientos
    summarySheet.ts     hoja Resumen
    styles.ts           colores y formatos compartidos
  ui/
    render.js           pinta resultados, estado y errores
    templates.js        pestaña Plantillas
    charts.js           gráficos
    aliasDialog.js      modal de comercios sin identificar
```

Dependencias en un solo sentido: `config/util → domain → pdf · excel · storage → ui → main`.
Solo `ui/` y `main.js` tocan el DOM; solo `storage/localStorage.ts` toca `localStorage`.

## Despliegue

GitHub Pages se publica con `.github/workflows/pages.yml`, que ejecuta `pnpm build` y sube `dist/`. Si la rama a publicar no tiene `vite.config.*` (versión anterior), sube los archivos tal cual.

pdf.js 3.11.174 (Apache-2.0) y ExcelJS 4.4.0 (MIT) vienen de npm y van dentro del bundle; sus licencias quedan en `dist/licenses.md`.


- Push / merge a `main` → publica `main` (siempre tiene prioridad).
- Etiqueta `deploy` en un PR → publica la rama del PR en vez de `main`; cada commit nuevo al PR se vuelve a publicar.
- Etiqueta `remove-flag-deploy` (o quitar `deploy`, o cerrar el PR sin merge) → vuelve a publicar `main` y limpia las etiquetas.
