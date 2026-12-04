/* Human review of templates (localStorage): template key -> "ok" | "mal". */
var LS = "pdf2excel.revision";

export function readReviews() {
  try {
    var v = JSON.parse(localStorage.getItem(LS));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch (e) { return {}; }
}

export function setReview(key, status) {
  var r = readReviews();
  if (status) r[key] = status; else delete r[key];
  try { localStorage.setItem(LS, JSON.stringify(r)); } catch (e) {}
  return r;
}
