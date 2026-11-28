import { API_BASE_URL as BFF_BASE_URL, getAuthHeaders } from "../api/client";
import { fetchConAuth } from "../auth/tokenManager";
import { pollJobStatus } from "../lib/jobPolling";
import { getCondominioIdActual } from "../utils/authStorage";

const API_BASE_URL = `${BFF_BASE_URL}/espacios-comunes`;

export interface BackendEspacio {
  id: number;
  nombre: string;
  descripcion?: string | null;
  capacidad: number;
  tarifa_hora: number;
  ubicacion?: string | null;
  estado: string;
  creado_en?: string;
  actualizado_en?: string;
}

export interface BackendReserva {
  id: number;
  espacio_id: number;
  usuario_sub: string;
  fecha_inicio: string;
  fecha_fin: string;
  estado: string;
  monto_total: number;
  expira_en?: string | null;
  creado_en: string;
}

export interface CrearReservaPayload {
  espacio_id: number;
  fecha_inicio: string;
  fecha_fin: string;
}

export async function listarEspacios(): Promise<BackendEspacio[]> {
  // Sin slash final: API Gateway matchea route keys de forma literal y la
  // ruta pública ("GET /api/v1/espacios-comunes/espacios") no acepta un
  // segmento final vacío (AWS rechaza esa route key al crearla). El BFF
  // igual normaliza a "/espacios/" antes de reenviar al microservicio.
  const condominioId = getCondominioIdActual();
  if (!condominioId) return [];
  const response = await fetchConAuth(`${API_BASE_URL}/espacios?condominio_id=${condominioId}`);
  if (!response.ok) {
    throw new Error(`Error al listar espacios: HTTP ${response.status}`);
  }
  return response.json();
}

export async function listarMisReservas(): Promise<BackendReserva[]> {
  const response = await fetchConAuth(`${API_BASE_URL}/reservas/`);
  if (!response.ok) {
    throw new Error(`Error al listar reservas: HTTP ${response.status}`);
  }
  return response.json();
}

/**
 * El BFF encola las mutaciones de reservas y responde 202 con un ticket:
 * se sondea el job hasta COMPLETADO (o lanza si FALLIDO / se agota el tiempo).
 */
async function esperarMutacion(response: Response): Promise<void> {
  if (response.status !== 202) return;
  const { status_url } = (await response.json()) as { status_url: string };
  await pollJobStatus(new URL(status_url, BFF_BASE_URL).href, {
    intervalMs: 2000,
    maxAttempts: 15,
    headers: getAuthHeaders(),
  });
}

// Pausa antes del único reintento: cubre cortes de red breves (cambio de wifi, reconexión móvil).
const REINTENTO_RED_MS = 500;

/**
 * Reintenta una vez si el fetch rechaza sin respuesta HTTP (`TypeError`). Reenvía el mismo `init`,
 * y por tanto la misma `Idempotency-Key` y body, así que el BFF deduplica si la primera sí llegó.
 * Cualquier respuesta HTTP (incluso 4xx/5xx) se devuelve tal cual; solo aplica a las mutaciones.
 */
async function fetchMutacion(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchConAuth(input, init);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    await new Promise((resolve) => setTimeout(resolve, REINTENTO_RED_MS));
    return fetchConAuth(input, init);
  }
}

/**
 * `Idempotency-Key` del BFF: una clave por acción del usuario. El 401 de `fetchConAuth` reintenta
 * con los mismos headers, así que la clave se reutiliza; un nuevo envío del usuario genera otra.
 */
export async function cancelarReserva(
  id: number,
  idempotencyKey: string = crypto.randomUUID(),
): Promise<void> {
  const response = await fetchMutacion(`${API_BASE_URL}/reservas/${id}`, {
    method: "DELETE",
    headers: { "Idempotency-Key": idempotencyKey },
  });
  if (!response.ok) {
    throw new Error(`Error al cancelar reserva: HTTP ${response.status}`);
  }
  await esperarMutacion(response);
}

export async function crearReserva(
  datos: CrearReservaPayload,
  idempotencyKey: string = crypto.randomUUID(),
): Promise<void> {
  const response = await fetchMutacion(`${API_BASE_URL}/reservas/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(datos),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Error al crear reserva (HTTP ${response.status}): ${errBody}`);
  }
  await esperarMutacion(response);
}
