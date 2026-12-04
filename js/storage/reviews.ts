/* Human review of templates (localStorage): template key -> "ok" | "mal". */
import type { ReviewState } from "../types.ts";

var LS = "pdf2excel.revision";

export function readReviews(): Record<string, ReviewState> {
  try {
    var v = JSON.parse(localStorage.getItem(LS)!);
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch (e) { return {}; }
}

/* status "" = remove the mark. */
export function setReview(key: string, status: ReviewState | "") {
  var r = readReviews();
  if (status) r[key] = status; else delete r[key];
  try { localStorage.setItem(LS, JSON.stringify(r)); } catch (e) {}
  return r;
}
