import { describe, it, expect } from "vitest";
import { componerUnidad, datosSolicitud, validateUnit } from "@/components/registro/types";

describe("validación de la unidad al completar el registro", () => {
  it("valida que condominioId sea obligatorio y rechaza caracteres no permitidos", () => {
    const errorVacio = validateUnit({
      condominioId: "",
      torre: "Torre A",
      piso: "3",
      numero: "302",
    });
    expect(errorVacio.condominioId).toBe("Selecciona un condominio.");

    const errorInyeccion = validateUnit({
      condominioId: "1",
      torre: "Torre A",
      piso: "3",
      numero: '<script>alert("xss")</script>',
    });
    expect(errorInyeccion.numero).toBe("El número contiene caracteres no permitidos.");

    const valido = validateUnit({
      condominioId: "1",
      torre: "Torre A",
      piso: "3",
      numero: "302-B",
    });
    expect(Object.keys(valido)).toHaveLength(0);
  });

  it("según el tipo de condominio exige o no torre y piso (partición de equivalencia)", () => {
    const base = { condominioId: "1", torre: "", piso: "", numero: "24" };

    // Tipo B (casas): sin torre ni piso es válido y se compone como casa.
    const casa = { ...base, condominioTipo: "B" };
    expect(validateUnit(casa)).toEqual({});
    expect(componerUnidad(casa)).toBe("Casa 24");
    expect(datosSolicitud({ ...casa, torre: "X", piso: "9" })).toEqual({ numero: "24" });

    // Tipo A (edificio): el piso es obligatorio, la torre no.
    const edificio = { ...base, condominioTipo: "A" };
    expect(validateUnit(edificio)).toEqual({ piso: "Ingresa el piso." });
    expect(componerUnidad({ ...edificio, piso: "3" })).toBe("Piso 3 · Unidad 24");
    expect(datosSolicitud({ ...edificio, piso: " 3 " })).toEqual({ numero: "24", piso: "3" });
    expect(datosSolicitud({ ...edificio, torre: "Torre B", piso: "3" })).toEqual({
      numero: "24",
      piso: "3",
      torre: "Torre B",
    });
    expect(componerUnidad({ ...edificio, torre: "Torre B", piso: "3" })).toBe(
      "Torre B · Piso 3 · Unidad 24",
    );
  });
});
