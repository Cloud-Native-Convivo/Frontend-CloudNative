import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as tokenManager from "../auth/tokenManager";
import * as jobPolling from "../lib/jobPolling";
import { guardarTokens } from "../auth/tokenManager";
import { cancelarReserva, crearReserva, listarMisReservas } from "./espaciosApi";

const REGEX_CLAVE = /^[A-Za-z0-9_\-.:]{1,128}$/;

describe("cancelarReserva", () => {
  afterEach(() => vi.restoreAllMocks());

  it("con 202 sondea el job del BFF hasta completar", async () => {
    vi.spyOn(tokenManager, "fetchConAuth").mockResolvedValue(
      new Response(JSON.stringify({ status_url: "/api/v1/espacios-comunes/jobs/t1" }), {
        status: 202,
      }),
    );
    const poll = vi.spyOn(jobPolling, "pollJobStatus").mockResolvedValue({});

    await cancelarReserva(7);

    expect(tokenManager.fetchConAuth).toHaveBeenCalledWith(
      expect.stringMatching(/\/espacios-comunes\/reservas\/7$/),
      {
        method: "DELETE",
        headers: { "Idempotency-Key": expect.stringMatching(REGEX_CLAVE) },
      },
    );
    expect(poll).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/espacios-comunes\/jobs\/t1$/),
      expect.any(Object),
    );
  });

  it("propaga el fallo del job", async () => {
    vi.spyOn(tokenManager, "fetchConAuth").mockResolvedValue(
      new Response(JSON.stringify({ status_url: "/api/v1/espacios-comunes/jobs/t2" }), {
        status: 202,
      }),
    );
    vi.spyOn(jobPolling, "pollJobStatus").mockRejectedValue(new Error("Reserva no encontrada"));

    await expect(cancelarReserva(7)).rejects.toThrow("Reserva no encontrada");
  });
});

describe("Idempotency-Key en mutaciones asíncronas", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const payload = {
    espacio_id: 1,
    fecha_inicio: "2026-12-01T10:00",
    fecha_fin: "2026-12-01T11:00",
  };
  const accepted = () =>
    new Response(JSON.stringify({ status_url: "/api/v1/espacios-comunes/jobs/t1" }), {
      status: 202,
    });
  const completado = () =>
    new Response(JSON.stringify({ ticket_id: "t1", estado: "COMPLETADO", resultado: {} }));
  const claveDe = (llamada: number) =>
    new Headers(fetchMock.mock.calls[llamada][1]?.headers).get("Idempotency-Key");

  beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("crearReserva y cancelarReserva envían una clave con formato válido", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("/jobs/") ? completado() : accepted(),
    );

    await crearReserva(payload);
    await cancelarReserva(7);

    const claves = fetchMock.mock.calls
      .filter(([, init]) => init?.method !== "GET")
      .map(([, init]) => new Headers(init?.headers).get("Idempotency-Key"));
    expect(claves).toHaveLength(2);
    for (const clave of claves) expect(clave).toMatch(REGEX_CLAVE);
  });

  it("dos acciones distintas usan claves distintas", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("/jobs/") ? completado() : accepted(),
    );

    await crearReserva(payload);
    await crearReserva(payload);

    const claves = fetchMock.mock.calls
      .filter(([, init]) => init?.method === "POST")
      .map(([, init]) => new Headers(init?.headers).get("Idempotency-Key"));
    expect(claves[0]).not.toBe(claves[1]);
  });

  it("el reintento tras 401 reutiliza la misma clave", async () => {
    vi.stubEnv("VITE_COGNITO_CLIENT_ID", "client-test");
    vi.stubEnv("VITE_COGNITO_DOMAIN", "convivo.auth.us-east-1.amazoncognito.com");
    vi.stubEnv("VITE_COGNITO_REDIRECT_URI", "http://localhost:5173/auth/callback");
    const jwt = (exp: number) => {
      const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "");
      return `${b64({ alg: "RS256" })}.${b64({ exp })}.firma`;
    };
    const vigente = () => jwt(Math.floor(Date.now() / 1000) + 3600);
    guardarTokens({ access_token: vigente(), refresh_token: "refresh" });
    fetchMock
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: vigente() })))
      .mockResolvedValueOnce(accepted())
      .mockResolvedValueOnce(completado());

    await crearReserva(payload);

    expect(claveDe(0)).toMatch(REGEX_CLAVE);
    expect(claveDe(2)).toBe(claveDe(0));
  });

  it("una clave explícita se respeta (reintento manual de la misma acción)", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("/jobs/") ? completado() : accepted(),
    );

    await crearReserva(payload, "clave-fija:1");

    expect(claveDe(0)).toBe("clave-fija:1");
  });

  it("los GET no envían Idempotency-Key", async () => {
    fetchMock.mockResolvedValue(new Response("[]"));

    await listarMisReservas();

    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).has("Idempotency-Key")).toBe(false);
  });

  describe("reintento ante error de red", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("error de red y luego éxito: 2 llamadas, misma clave y body", async () => {
      fetchMock
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce(new Response(null, { status: 200 }));

      const promesa = crearReserva(payload);
      await vi.runAllTimersAsync();
      await promesa;

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(claveDe(1)).toBe(claveDe(0));
      expect(claveDe(0)).toMatch(REGEX_CLAVE);
      expect(fetchMock.mock.calls[1][1]?.body).toBe(fetchMock.mock.calls[0][1]?.body);
    });

    it("dos errores de red: propaga tras 2 llamadas", async () => {
      fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

      const promesa = cancelarReserva(7);
      const resultado = expect(promesa).rejects.toThrow("Failed to fetch");
      await vi.runAllTimersAsync();
      await resultado;

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(claveDe(1)).toBe(claveDe(0));
    });

    it("HTTP 503: no reintenta", async () => {
      fetchMock.mockResolvedValue(new Response("caído", { status: 503 }));

      await expect(crearReserva(payload)).rejects.toThrow("HTTP 503");

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("AbortError: no reintenta", async () => {
      fetchMock.mockRejectedValue(new DOMException("abortado", "AbortError"));

      await expect(crearReserva(payload)).rejects.toThrow("abortado");

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("los GET no se reintentan ante error de red", async () => {
      fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

      await expect(listarMisReservas()).rejects.toThrow("Failed to fetch");

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
