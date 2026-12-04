/**
 * Dirección de la API. En local va vacía: /api la reenvía Vite al backend (mismo origen).
 * En la versión online (Vercel) es la URL pública del backend en Railway (VITE_API_URL).
 */
export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

const SIN_CONEXION = API_BASE
  ? 'No se puede contactar con la API. Si llevaba un rato sin visitas, el servidor tarda unos segundos en despertar: vuelve a intentarlo.'
  : 'No se puede contactar con la API. ¿Está arrancado el backend (npm run dev)?';

export interface DetalleError {
  campo: string;
  mensaje: string;
}

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    public status: number,
    public detalle: DetalleError[] | null = null,
    public codigo: string | number | null = null,
  ) {
    super(mensaje);
  }
}

/** GET JSON a la API. El AbortSignal (de TanStack Query) permite cancelar la petición. */
export async function getJson<T>(ruta: string, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API_BASE + ruta, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ErrorApi(SIN_CONEXION, 0);
  }
  const cuerpo = await r.json().catch(() => null);
  if (!r.ok) {
    const detalle = Array.isArray(cuerpo?.detalle) ? (cuerpo.detalle as DetalleError[]) : null;
    throw new ErrorApi(cuerpo?.error ?? `Error HTTP ${r.status}`, r.status, detalle, cuerpo?.codigo ?? null);
  }
  return cuerpo as T;
}

/** POST (acciones que ejecutan algo en vivo: EXPLAIN ANALYZE, demo de triggers, explorador). Cuerpo JSON opcional. */
export async function postJson<T>(ruta: string, signal?: AbortSignal, envio?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API_BASE + ruta, {
      method: 'POST',
      signal,
      headers: envio === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: envio === undefined ? undefined : JSON.stringify(envio),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ErrorApi(SIN_CONEXION, 0);
  }
  const cuerpo = await r.json().catch(() => null);
  if (!r.ok) {
    const detalle = Array.isArray(cuerpo?.detalle) ? (cuerpo.detalle as DetalleError[]) : null;
    throw new ErrorApi(cuerpo?.error ?? `Error HTTP ${r.status}`, r.status, detalle, cuerpo?.codigo ?? null);
  }
  return cuerpo as T;
}

/** POST / PATCH / DELETE con cuerpo JSON (escrituras del CRUD) */
export async function enviarJson<T>(metodo: 'POST' | 'PATCH' | 'DELETE', ruta: string, envio: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(API_BASE + ruta, {
      method: metodo,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(envio),
    });
  } catch {
    throw new ErrorApi(SIN_CONEXION, 0);
  }
  const cuerpo = await r.json().catch(() => null);
  if (!r.ok) {
    const detalle = Array.isArray(cuerpo?.detalle) ? (cuerpo.detalle as DetalleError[]) : null;
    throw new ErrorApi(cuerpo?.error ?? `Error HTTP ${r.status}`, r.status, detalle, cuerpo?.codigo ?? null);
  }
  return cuerpo as T;
}
