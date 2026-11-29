import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "@/context/authContext";
import RegistroCuenta from "@/pages/RegistroCuenta";
import * as condominiosApi from "@/services/condominiosApi";
import * as loginGoogle from "@/auth/iniciarLoginGoogle";
import type { User } from "@/types";

function renderPagina(user: User | null = null) {
  return render(
    <AuthContext.Provider
      value={{ user, role: user?.role ?? null, setRole: vi.fn(), setUser: vi.fn() }}
    >
      <MemoryRouter initialEntries={["/crear-cuenta"]}>
        <Routes>
          <Route path="/crear-cuenta" element={<RegistroCuenta />} />
          <Route path="/login" element={<p>Login</p>} />
          <Route path="/completar-registro" element={<p>Completar registro</p>} />
          <Route path="/mi-dashboard" element={<p>Mi dashboard</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("RegistroCuenta (registro real con Google)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("explica los 3 pasos reales y ofrece crear la cuenta con Google", () => {
    renderPagina();

    expect(screen.getByRole("heading", { name: "Crear cuenta" })).toBeInTheDocument();
    const pasos = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(pasos.some((t) => t?.includes("Crea tu cuenta con Google"))).toBe(true);
    expect(pasos.some((t) => t?.includes("Indica tu condominio y unidad"))).toBe(true);
    expect(pasos.some((t) => t?.includes("La administración aprueba tu solicitud"))).toBe(true);
    expect(screen.getByRole("button", { name: "Crear cuenta con Google" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Ingresar" })).toHaveAttribute("href", "/login");
  });

  it("el botón inicia el login de Cognito con Google", () => {
    const iniciar = vi.spyOn(loginGoogle, "iniciarLoginGoogle").mockResolvedValue();
    renderPagina();

    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta con Google" }));

    expect(iniciar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /Conectando con Google/ })).toBeDisabled();
  });

  it("no consulta condominios ni muestra un formulario falso", () => {
    const obtener = vi.spyOn(condominiosApi, "obtenerCondominios");
    renderPagina();

    expect(obtener).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/Cuenta creada/i)).not.toBeInTheDocument();
  });

  it("redirige a completar el registro si el residente no tiene asignación", () => {
    renderPagina({ nombre: "Ana", unidad: "Sin unidad asignada", role: "residente" });

    expect(screen.getByText("Completar registro")).toBeInTheDocument();
  });

  it("redirige al panel del rol si ya tiene asignación", () => {
    renderPagina({
      nombre: "Ana",
      unidad: "Piso 3 · Unidad 302",
      role: "residente",
      condominioId: "1",
    });

    expect(screen.getByText("Mi dashboard")).toBeInTheDocument();
  });
});
