/* Turns the raw operations from the PDF into the statement:
   normalised rows, opening/closing balance, totals and balance check. */
import { transitConcept } from "../config.js";
import { num, round2 } from "../util.js";
import { fields, isTransit } from "./classify.js";

function totals(rows) {
  return {
    totalCredit: rows.reduce(function (a, r) { return a + (r.credit || 0); }, 0),
    totalDebit: rows.reduce(function (a, r) { return a + (r.debit || 0); }, 0)
  };
}

/* txs: [{ page, date, ref[], obs[], oper, amount[], balance[] }] as they come out of the PDF. */
export function buildStatement(txs, meta) {
  if (!txs.length) throw new Error("No se encontró ninguna operación en el PDF. ¿Es un estado de cuenta de Banca Remota?");
  var rows = [], date = "", first = txs[0];
  var opening = null;

  if (/Saldo\s*Inicial/i.test(first.obs.join(""))) {
    opening = num(first.balance.join(""));
    date = first.date;
    txs = txs.slice(1);
  }

  txs.forEach(function (t) {
    if (t.date) date = t.date;
    var f = fields(t.obs.join(""), t.oper === "DB" ? "DB" : "CR");
    var amount = num(t.amount.join("")) || 0;
    rows.push({
      date: date,
      ref: t.ref.join("").replace(/\s/g, ""),
      desc: f.desc,
      merchant: f.merchant,
      pdfMerchant: f.pdfMerchant,
      fixedMerchant: f.fixedMerchant,
      concept: isTransit(date, f.obs) ? transitConcept(f.concept) : f.concept,
      debit: t.oper === "DB" ? amount : null,
      credit: t.oper === "DB" ? null : amount,
      bankBalance: num(t.balance.join("")),
      obs: f.obs,
      page: t.page
    });
  });

  if (opening === null && rows.length) {
    var r0 = rows[0];
    opening = (r0.bankBalance || 0) - (r0.credit || 0) + (r0.debit || 0);
  }

  var run = opening, mism = 0;
  rows.forEach(function (r) {
    run = round2(run - (r.debit || 0) + (r.credit || 0));
    r.calcBalance = run;
    r.diff = r.bankBalance === null ? 0 : round2(run - r.bankBalance);
    if (r.diff !== 0) mism++;
  });

  meta.date = date;
  if (!meta.period && date) meta.period = date;
  var t = totals(rows);
  return {
    rows: rows, meta: meta, opening: opening, closing: run, mismatches: mism,
    totalCredit: t.totalCredit, totalDebit: t.totalDebit
  };
}

export { totals };
