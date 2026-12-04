/* Pure formatting and text helpers. */

export function fmt(n: number | "" | null | undefined) {
  if (n === null || n === undefined || n === "") return "";
  var neg = n < 0, s = Math.abs(n).toFixed(2), p = s.split(".");
  var int = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (neg ? "-" : "") + int + "." + p[1];
}

export function num(txt: string | null | undefined) {
  var t = (txt || "").replace(/\s/g, "").replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return parseFloat(t);
}

/* Strips accents: the PDF writes "COMISION"/"BONIFICACION" without them,
   but the normalised description may already have them. */
export function stripAccents(t: string | null | undefined): string {
  /* The cast keeps the check for browsers without normalize. */
  return ((t || "") as { normalize?: unknown }).normalize ? (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "") : (t || "");
}

export function round2(n: number) { return Math.round(n * 100) / 100; }
