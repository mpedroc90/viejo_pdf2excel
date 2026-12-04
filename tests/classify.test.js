import { describe, it, expect } from "vitest";
import {
  concepto, fields, fechaDesc, fechasCandidatas, conceptosCandidatos, esTransito, comercioMatch
} from "../js/domain/classify.js";

describe("concepto", () => {
  it.each([
    ["TRANSFERENCIA AUTOMATICA", "DB", "Transferencia automática"],
    ["TRANSF. AUTOMATICA", "CR", "Transferencia automática"],
    ["COBRO POR COMISION A COMERCIO", "DB", "Comisión"],
    ["BONIFICACION A COMERCIO", "CR", "Bonificación"],
    ["BONIF A COMERCIO", "CR", "Bonificación"],
    ["NÓMINA septiembre", "DB", "Nómina"],
    ["PAGO DE SERVICIO", "CR", "Pago recibido"],
    ["Compra de pan", "DB", "Otro"]
  ])("%s (%s) es %s", (obs, oper, esperado) => {
    expect(concepto(obs, oper)).toBe(esperado);
  });

  it("ignora la regla de comisión en un crédito", () => {
    expect(concepto("DET PAGO venta Comision: 1.00", "CR")).toBe("Pago recibido");
  });

  it("ignora la regla de bonificación en un débito", () => {
    expect(concepto("BONIFICACION A COMERCIO", "DB")).toBe("Otro");
  });

  it("no confunde 'Importe a bonificar' con una bonificación", () => {
    expect(concepto("Importe a bonificar 3.00", "CR")).toBe("Otro");
  });

  it("sin sentido conocido no filtra por débito o crédito", () => {
    expect(concepto("COMISION")).toBe("Comisión");
  });

  it("aplica las reglas en orden de prioridad", () => {
    expect(concepto("COMISION TRANSFERENCIA AUTOMATICA", "DB")).toBe("Transferencia automática");
  });
});

describe("fields", () => {
  it("extrae descripción, comercio, tarjeta y concepto de un pago", () => {
    const obs = "COMERCIO: Bodega Inventada .DATOS BENEFI  DET PAGO Venta de pan .DET PAGO Tarjeta: 9200XXXX1234";
    expect(fields(obs, "CR")).toEqual({
      desc: "Venta de pan | Tarjeta 9200XXXX1234",
      comercio: "Bodega Inventada",
      comercioPdf: "Bodega Inventada",
      comercioFijo: false,
      concepto: "Pago recibido",
      obs: "COMERCIO: Bodega Inventada .DATOS BENEFI DET PAGO Venta de pan .DET PAGO Tarjeta: 9200XXXX1234"
    });
  });

  it("un código conocido gana sobre el nombre de comercio del PDF", () => {
    const f = fields("COMERCIO: Nombre Raro .DATOS BENEFI cod 4235584", "CR");
    expect(f.comercio).toBe("4235584 - Tienda La Tuya");
    expect(f.comercioPdf).toBe("Nombre Raro");
    expect(f.comercioFijo).toBe(true);
  });

  it.each([
    ["COMISION POR ACREDITACION DE NOMINA", "Comision por acreditacion de nomina"],
    ["COBRO POR COMISION A COMERCIO", "Comision por cobro a comercio"],
    ["Cobro de Comision por Transferencia", "Comision por transferencia"],
    ["NOMINA septiembre", "Nomina"],
    ["BONIF A COMERCIO", "Bonificación"],
    ["TRANSF AUTOMATICA", "Transferencia automática"],
    ["Compra   de pan", "Compra de pan"]
  ])("describe '%s' como '%s'", (obs, desc) => {
    expect(fields(obs, "DB").desc).toBe(desc);
  });

  it("recorta a 140 caracteres una observación sin forma conocida", () => {
    expect(fields("x".repeat(200), "DB").desc).toBe("x".repeat(140));
  });
});

describe("comercioMatch", () => {
  it("señala el nombre tras COMERCIO:", () => {
    expect(comercioMatch("COMERCIO: Bodega Inventada .DATOS BENEFI"))
      .toEqual({ index: 10, len: 16, src: "COMERCIO:" });
  });

  it("señala un código conocido", () => {
    expect(comercioMatch("Pago 4235585 ok")).toEqual({ index: 5, len: 7, src: "código 4235585" });
  });

  it("devuelve null sin comercio", () => {
    expect(comercioMatch("Compra de pan")).toBeNull();
  });
});

describe("fechaDesc", () => {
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
  ])("lee '%s' con la regla %s", (obs, src, d, m, y) => {
    expect(fechaDesc(obs)).toMatchObject({ src, d, m, y });
  });

  it("dice dónde está la fecha en el texto", () => {
    expect(fechaDesc("Pago FECHA: 12.08.26")).toMatchObject({ index: 5, len: 15 });
  });

  it("marca como ambigua una fecha TM de tres dígitos", () => {
    expect(fechaDesc("TM 2026111")).toMatchObject({
      d: 11, m: 1, y: 2026,
      ambiguous: [{ d: 11, m: 1, y: 2026 }, { d: 1, m: 11, y: 2026 }]
    });
  });

  it("respeta la prioridad de las reglas, no el orden en el texto", () => {
    expect(fechaDesc("VENCTO 31.08.26 FECHA: 02.09.26")).toMatchObject({ src: "FECHA", d: 2, m: 9 });
  });

  it("descarta un mes imposible", () => {
    expect(fechaDesc("FECHA: 12.13.26")).toBeNull();
  });
});

describe("fechasCandidatas", () => {
  it("lista la fecha usada, las no usadas y las que no tienen regla", () => {
    expect(fechasCandidatas("FECHA: 12.08.26 VENCTO 31.08.26 emitido 05-08-2026")).toEqual([
      { src: "FECHA", index: 0, len: 15, valor: "12/08/2026", usada: true },
      { src: "VENCTO", index: 16, len: 15, valor: "31/08/2026", usada: false },
      { src: "SIN_PATRON", index: 40, len: 10, valor: "", usada: false }
    ]);
  });
});

describe("conceptosCandidatos", () => {
  it("indica qué regla se usa y cuál se descarta por el sentido", () => {
    expect(conceptosCandidatos("COMISION DET PAGO", "CR")).toEqual([
      { cat: "Comisión", index: 0, len: 8, descartada: true, usada: false },
      { cat: "Pago recibido", index: 9, len: 8, descartada: false, usada: true }
    ]);
  });
});

describe("esTransito", () => {
  it.each([
    ["01/09/2026", "FECHA: 31.08.26", true],
    ["01/09/2026", "FECHA: 01.09.25", true],
    ["30/09/2026", "FECHA: 01.09.26", false],
    ["01/09/2026", "Compra de pan", false],
    ["", "FECHA: 31.08.26", false]
  ])("fila %s con '%s' → %s", (fecha, obs, esperado) => {
    expect(esTransito(fecha, obs)).toBe(esperado);
  });
});
