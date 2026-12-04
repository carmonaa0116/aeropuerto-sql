/**
 * Dirección de la API. En local va vacía: /api la reenvía Vite al backend (mismo origen).
 * Si el frontend se publica aparte (p. ej. en Vercel), VITE_API_URL es la URL pública del backend.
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

/**
 * Convierte la respuesta en datos o en ErrorApi. Si la API no está detrás de la URL
 * (p. ej. el frontend en Vercel sin backend), el servidor devuelve la página HTML con
 * un 200: eso también es un error de conexión, no datos vacíos.
 */
async function leerRespuesta<T>(r: Response): Promise<T> {
  const esJson = (r.headers.get('content-type') ?? '').includes('application/json');
  const cuerpo = esJson ? await r.json().catch(() => null) : null;
  // ¿Responde de verdad nuestra API? Siempre devuelve JSON, y sus errores llevan `error`
  // como texto. HTML, vacío o el 404 en JSON de Vercel ({"error": {...}}) = no hay API detrás.
  const esNuestraApi = cuerpo !== null && typeof cuerpo === 'object' && (r.ok || typeof cuerpo.error === 'string');
  if (!esNuestraApi && r.status !== 499) {
    throw new ErrorApi(`${SIN_CONEXION} (la dirección de la API no devuelve datos)`, 0);
  }
  if (!r.ok) {
    const detalle = Array.isArray(cuerpo?.detalle) ? (cuerpo.detalle as DetalleError[]) : null;
    throw new ErrorApi(cuerpo?.error ?? `Error HTTP ${r.status}`, r.status, detalle, cuerpo?.codigo ?? null);
  }
  if (cuerpo === null) {
    throw new ErrorApi(`${SIN_CONEXION} (la dirección de la API no devuelve datos)`, 0);
  }
  return cuerpo as T;
}

// ------------------------------------------------------------------
// Respaldo sin conexión: copia de algunas respuestas de la API, sacada de la base de
// datos real con `npm run respaldo` (app/scripts/exportar-respaldo.mjs). Solo se usa
// si la API no responde (p. ej. el frontend en Vercel sin backend). Cada archivo se
// descarga aparte y solo cuando hace falta.
// ------------------------------------------------------------------
const ARCHIVOS_RESPALDO = import.meta.glob<unknown>('./respaldo/*.json', { import: 'default' });

/** Ruta de la API -> archivo de respaldo (sin parámetros: las respuestas por defecto). */
export const RUTAS_RESPALDO: Record<string, string> = {
  '/api/proyecto/cifras': 'cifras',
  '/api/presentacion/salidas': 'salidas',
  '/api/modelo': 'modelo',
  '/api/presentacion/mapa': 'mapa',
  '/api/presentacion/escalas': 'escalas',
  '/api/consultas/q02': 'q02',
  '/api/consultas/q05': 'q05',
};

async function respaldo(ruta: string): Promise<unknown> {
  const archivo = RUTAS_RESPALDO[ruta];
  const cargar = archivo ? ARCHIVOS_RESPALDO[`./respaldo/${archivo}.json`] : undefined;
  if (!cargar) return undefined;
  const datos = await cargar();
  // Marca para que la interfaz no lo presente como "en vivo"
  return datos && typeof datos === 'object' && !Array.isArray(datos) ? { ...datos, respaldo: true } : datos;
}

/** true si los datos vienen de la copia guardada (sin API), no de la base de datos en vivo */
export const esRespaldo = (d: unknown): boolean =>
  !!d && typeof d === 'object' && (d as { respaldo?: unknown }).respaldo === true;

/** GET JSON a la API. El AbortSignal (de TanStack Query) permite cancelar la petición. */
export async function getJson<T>(ruta: string, signal?: AbortSignal): Promise<T> {
  try {
    let r: Response;
    try {
      r = await fetch(API_BASE + ruta, { signal, headers: { Accept: 'application/json' } });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      throw new ErrorApi(SIN_CONEXION, 0);
    }
    return await leerRespuesta<T>(r);
  } catch (e) {
    // Sin API: si hay copia guardada de esta respuesta, se usa
    if (e instanceof ErrorApi && e.status === 0) {
      const guardado = await respaldo(ruta);
      if (guardado !== undefined) return guardado as T;
    }
    throw e;
  }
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
  return leerRespuesta<T>(r);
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
  return leerRespuesta<T>(r);
}
