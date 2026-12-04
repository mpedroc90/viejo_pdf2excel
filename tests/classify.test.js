import { describe, it, expect } from "vitest";
import {
  conceptOf, fields, descriptionDate, candidateDates, candidateConcepts, isTransit, matchMerchant
} from "../src/domain/classify.ts";

describe("conceptOf", () => {
  it.each([
    ["TRANSFERENCIA AUTOMATICA", "DB", "Transferencia automática"],
    ["TRANSF. AUTOMATICA", "CR", "Transferencia automática"],
    ["COBRO POR COMISION A COMERCIO", "DB", "Comisión"],
    ["BONIFICACION A COMERCIO", "CR", "Bonificación"],
    ["BONIF A COMERCIO", "CR", "Bonificación"],
    ["NÓMINA septiembre", "DB", "Nómina"],
    ["PAGO DE SERVICIO", "CR", "Pago recibido"],
    ["Compra de pan", "DB", "Otro"]
  ])("%s (%s) is %s", (obs, oper, expected) => {
    expect(conceptOf(obs, oper)).toBe(expected);
  });

  it("ignores the commission rule on a credit", () => {
    expect(conceptOf("DET PAGO venta Comision: 1.00", "CR")).toBe("Pago recibido");
  });

  it("ignores the bonus rule on a debit", () => {
    expect(conceptOf("BONIFICACION A COMERCIO", "DB")).toBe("Otro");
  });

  it("does not mistake 'Importe a bonificar' for a bonus", () => {
    expect(conceptOf("Importe a bonificar 3.00", "CR")).toBe("Otro");
  });

  it("does not filter by debit or credit when the direction is unknown", () => {
    expect(conceptOf("COMISION")).toBe("Comisión");
  });

  it("applies the rules in priority order", () => {
    expect(conceptOf("COMISION TRANSFERENCIA AUTOMATICA", "DB")).toBe("Transferencia automática");
  });
});

describe("fields", () => {
  it("extracts description, merchant, card and concept from a payment", () => {
    const obs = "COMERCIO: Bodega Inventada .DATOS BENEFI  DET PAGO Venta de pan .DET PAGO Tarjeta: 9200XXXX1234";
    expect(fields(obs, "CR")).toEqual({
      desc: "Venta de pan | Tarjeta 9200XXXX1234",
      merchant: "Bodega Inventada",
      pdfMerchant: "Bodega Inventada",
      fixedMerchant: false,
      concept: "Pago recibido",
      obs: "COMERCIO: Bodega Inventada .DATOS BENEFI DET PAGO Venta de pan .DET PAGO Tarjeta: 9200XXXX1234"
    });
  });

  it("prefers a known code over the merchant name in the PDF", () => {
    const f = fields("COMERCIO: Nombre Raro .DATOS BENEFI cod 4235584", "CR");
    expect(f.merchant).toBe("4235584 - Tienda La Tuya");
    expect(f.pdfMerchant).toBe("Nombre Raro");
    expect(f.fixedMerchant).toBe(true);
  });

  it.each([
    ["COMISION POR ACREDITACION DE NOMINA", "Comision por acreditacion de nomina"],
    ["COBRO POR COMISION A COMERCIO", "Comision por cobro a comercio"],
    ["Cobro de Comision por Transferencia", "Comision por transferencia"],
    ["NOMINA septiembre", "Nomina"],
    ["BONIF A COMERCIO", "Bonificación"],
    ["TRANSF AUTOMATICA", "Transferencia automática"],
    ["Compra   de pan", "Compra de pan"]
  ])("describes '%s' as '%s'", (obs, desc) => {
    expect(fields(obs, "DB").desc).toBe(desc);
  });

  it("cuts an unrecognised observation to 140 characters", () => {
    expect(fields("x".repeat(200), "DB").desc).toBe("x".repeat(140));
  });
});

describe("matchMerchant", () => {
  it("points at the name after COMERCIO:", () => {
    expect(matchMerchant("COMERCIO: Bodega Inventada .DATOS BENEFI"))
      .toEqual({ index: 10, len: 16, src: "COMERCIO:" });
  });

  it("points at a known code", () => {
    expect(matchMerchant("Pago 4235585 ok")).toEqual({ index: 5, len: 7, src: "código 4235585" });
  });

  it("returns null without a merchant", () => {
    expect(matchMerchant("Compra de pan")).toBeNull();
  });
});

describe("descriptionDate", () => {
  it.each([
    ["FECHA: 12.08.26", "FECHA", 12, 8, 2026],
    ["FECHA CONTABLE: 04.09.2026", "FECHA_CONTABLE", 4, 9, 2026],
    ["FECHA PAGO 2026.09.01", "FECHA_PAGO_YMD", 1, 9, 2026],
    ["PERIODO A LIQUIDAR:31.08.2026", "PERIODO_LIQUIDAR", 31, 8, 2026],
    ["Fecha Pago:11.09.2026", "FECHA_PAGO_DMY", 11, 9, 2026],
    ["Mes.año: 08.2026", "MES_ANO", null, 8, 2026],
    ["Compensacion del dia 300826", "ENZONA_DIA", 30, 8, 2026],
    ["ADJUNTO TM 2026826", "TM", 26, 8, 2026],
    ["VENCTO 31.08.26", "VENCTO", 31, 8, 2026],
    ["REF UNICA RU260909001964100026", "REF_UNICA_RU", 9, 9, 2026]
  ])("reads '%s' with rule %s", (obs, src, d, m, y) => {
    expect(descriptionDate(obs)).toMatchObject({ src, d, m, y });
  });

  it("says where the date sits in the text", () => {
    expect(descriptionDate("Pago FECHA: 12.08.26")).toMatchObject({ index: 5, len: 15 });
  });

  it("flags a three-digit TM date as ambiguous", () => {
    expect(descriptionDate("TM 2026111")).toMatchObject({
      d: 11, m: 1, y: 2026,
      ambiguous: [{ d: 11, m: 1, y: 2026 }, { d: 1, m: 11, y: 2026 }]
    });
  });

  it("follows rule priority, not position in the text", () => {
    expect(descriptionDate("VENCTO 31.08.26 FECHA: 02.09.26")).toMatchObject({ src: "FECHA", d: 2, m: 9 });
  });

  it("rejects an impossible month", () => {
    expect(descriptionDate("FECHA: 12.13.26")).toBeNull();
  });
});

describe("candidateDates", () => {
  it("lists the used date, unused ones and ones no rule matches", () => {
    expect(candidateDates("FECHA: 12.08.26 VENCTO 31.08.26 emitido 05-08-2026")).toEqual([
      { src: "FECHA", index: 0, len: 15, value: "12/08/2026", used: true },
      { src: "VENCTO", index: 16, len: 15, value: "31/08/2026", used: false },
      { src: "SIN_PATRON", index: 40, len: 10, value: "", used: false }
    ]);
  });
});

describe("candidateConcepts", () => {
  it("says which rule is used and which is discarded by direction", () => {
    expect(candidateConcepts("COMISION DET PAGO", "CR")).toEqual([
      { cat: "Comisión", index: 0, len: 8, discarded: true, used: false },
      { cat: "Pago recibido", index: 9, len: 8, discarded: false, used: true }
    ]);
  });
});

describe("isTransit", () => {
  it.each([
    ["01/09/2026", "FECHA: 31.08.26", true],
    ["01/09/2026", "FECHA: 01.09.25", true],
    ["30/09/2026", "FECHA: 01.09.26", false],
    ["01/09/2026", "Compra de pan", false],
    ["", "FECHA: 31.08.26", false]
  ])("row %s with '%s' → %s", (date, obs, expected) => {
    expect(isTransit(date, obs)).toBe(expected);
  });
});
