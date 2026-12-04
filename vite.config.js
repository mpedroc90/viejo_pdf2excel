import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative URLs: GitHub Pages serves the site under a subpath.
  base: "./",
  plugins: [react()],
  resolve: {
    alias: [
      // The prebuilt browser bundle, for the build and the tests alike (Node would pick another one).
      { find: /^exceljs$/, replacement: fileURLToPath(new URL("node_modules/exceljs/dist/exceljs.min.js", import.meta.url)) }
    ]
  },
  build: {
    // pdf.js and ExcelJS stay in the initial load: with no service worker, a lazy chunk could fail offline.
    chunkSizeWarningLimit: 2000,
    modulePreload: { polyfill: false },
    // Keeps the notices inside the libraries (ExcelJS carries its own dependencies' ones).
    rolldownOptions: { output: { comments: { legal: true } } },
    // Notices of the bundled libraries. Not under .vite/, which the Pages upload could skip.
    license: { fileName: "licenses.md" }
  }
});
