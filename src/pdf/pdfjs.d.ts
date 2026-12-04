/* pdfjs-dist types its main entry only; the parser imports the minified build. */
declare module "pdfjs-dist/build/pdf.min.js" {
  export * from "pdfjs-dist";
  const library: typeof import("pdfjs-dist") | undefined;
  export default library;
}
