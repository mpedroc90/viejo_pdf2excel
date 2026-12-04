import { describe, it, expect } from "vitest";
import { plantillas, similitud, alinea, tokeniza } from "../js/domain/drain.js";

const fila = (obs, o) => ({ obs, credito: 1, debito: null, concepto: "Otro", fecha: "01/09/2026", ...o });
const textos = (rows) => plantillas(rows).map((p) => p.plantilla);

describe("tokeniza", () => {
  it.each([
    ["Tarjeta: 9200XXXX1234", ["Tarjeta:", "<*>"]],
    ["REF 1234 5678 ok", ["REF", "<*>", "ok"]],
    ["FECHA: 01.09.26", ["FECHA:", "<*>"]],
    ["COMERCIO: Bodega La Esquina .DATOS BENEFI", ["COMERCIO:", "<*>", ".DATOS", "BENEFI"]],
    ["", []]
  ])("'%s'", (texto, tokens) => {
    expect(tokeniza(texto)).toEqual(tokens);
  });
});

describe("similitud", () => {
  it("es la fracción de posiciones iguales", () => {
    expect(similitud(["a", "<*>", "c", "d"], ["a", "<*>", "x", "d"])).toBe(0.75);
  });

  it("es 0 con distinto número de tokens o listas vacías", () => {
    expect(similitud(["a"], ["a", "b"])).toBe(0);
    expect(similitud([], [])).toBe(0);
  });
});

describe("alinea", () => {
  it("un <*> multi absorbe varios tokens", () => {
    expect(alinea(["a", "<*>", "d"], [false, true, false], ["a", "b", "c", "d"])).toEqual([0, 1, 1, 2]);
  });

  it("un <*> simple casa solo un token", () => {
    expect(alinea(["a", "<*>", "d"], [false, false, false], ["a", "b", "c", "d"])).toBeNull();
    expect(alinea(["a", "<*>", "d"], [false, false, false], ["a", "b", "d"])).toEqual([0, 1, 2]);
  });
});

describe("plantillas", () => {
  const rows = [
    fila("NOMINA mensual", { credito: null, debito: 5, concepto: "Nómina" }),
    fila("PAGO DE SERVICIO REF 111 FECHA: 01.09.26", { credito: 10, concepto: "Pago recibido" }),
    fila("PAGO DE SERVICIO REF 222 FECHA: 02.09.26", { credito: 20, concepto: "Pago recibido" })
  ];

  it("resume cada grupo, de más a menos frecuente", () => {
    const [pago, nomina] = plantillas(rows);
    expect(pago).toMatchObject({
      plantilla: "PAGO DE SERVICIO REF <*> FECHA: <*>",
      n: 2, cr: 30, db: 0, ids: [1, 2],
      concepto: "Pago recibido",
      auto: { DB: "", CR: "Pago recibido" },
      marcas: [["con"], ["con"], ["con"], [], [], ["fec"], ["fec"]],
      fechaSrc: "FECHA", comercioSrc: "",
      ejemplo: "PAGO DE SERVICIO REF 111 FECHA: 01.09.26",
      avisos: ["sin-comercio"]
    });
    expect(pago.ejemplos[0]).toMatchObject({
      concepto: "Pago recibido", conceptoTxt: "PAGO DE SERVICIO",
      fecha: "01/09/2026", fechaTxt: "FECHA: 01.09.26", fechaFila: "01/09/2026"
    });
    expect(nomina).toMatchObject({
      n: 1, cr: 0, db: 5, auto: { DB: "Nómina", CR: "" }, avisos: ["sin-fecha", "sin-comercio"]
    });
  });

  it("guarda como mucho cinco ejemplos", () => {
    const seis = [1, 2, 3, 4, 5, 6].map((n) => fila("REF " + n));
    expect(plantillas(seis)[0].ejemplos).toHaveLength(5);
  });

  it("generaliza la palabra que cambia", () => {
    expect(textos([fila("PAGO DE JUAN ok"), fila("PAGO DE ANA ok")])).toEqual(["PAGO DE <*> ok"]);
  });

  it("junta en la segunda pasada nombres de distinto número de palabras", () => {
    const [p, ...resto] = plantillas([
      fila("PAGO DE JUAN PEREZ ok"), fila("PAGO DE ANA LOPEZ ok"), fila("PAGO DE LUIS ok")
    ]);
    expect(resto).toEqual([]);
    expect(p).toMatchObject({ plantilla: "PAGO DE <*> ok", multi: [false, false, true, false], ids: [0, 1, 2] });
  });

  it("junta un grupo cuyo texto cabe en el <*> multi de otro", () => {
    const [p, ...resto] = plantillas([
      fila("PAGO DE JUAN PEREZ ok"), fila("PAGO DE ANA LOPEZ ok"), fila("PAGO DE MARIA DEL SOL ok")
    ]);
    expect(resto).toEqual([]);
    expect(p).toMatchObject({ plantilla: "PAGO DE <*> ok", ids: [0, 1, 2] });
  });

  it("junta grupos que el árbol separó si no se contradicen", () => {
    expect(textos([fila("REF 5 pago"), fila("REF abc pago")])).toEqual(["REF <*> pago"]);
  });

  it("no junta grupos con palabras fijas distintas al principio", () => {
    expect(textos([fila("VENTA pan hoy"), fila("VENTA ron hoy")])).toEqual(["VENTA pan hoy", "VENTA ron hoy"]);
  });

  it("toma el concepto por reglas, sin prefijo de Tránsito ni elección aplicada", () => {
    const [p] = plantillas([
      fila("REF 1", { concepto: "Tránsito · Nómina" }),
      fila("REF 2", { concepto: "Elegido", conceptoAuto: "Nómina" })
    ]);
    expect(p.concepto).toBe("Nómina");
    expect(p.avisos).not.toContain("mixto");
  });

  it("avisa si las filas de un grupo tienen conceptos distintos", () => {
    const [p] = plantillas([fila("REF 1", { concepto: "Nómina" }), fila("REF 2", { concepto: "Otro" })]);
    expect(p.avisos).toContain("mixto");
  });

  it("avisa de otra fecha y otro concepto que no se usan", () => {
    const [p] = plantillas([fila("COMISION DET PAGO FECHA: 01.09.26 VENCTO 31.08.26")]);
    expect(p.avisos).toEqual(["sin-comercio", "alt-fec", "alt-con"]);
  });
});
