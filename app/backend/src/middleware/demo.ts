import type { RequestHandler } from 'express';
import { config } from '../config.js';

/**
 * Protecciones de la versión online (demo pública). En local no hacen nada:
 * SOLO_LECTURA=false y LIMITE_PETICIONES_MIN=0 por defecto.
 */

// Escrituras que pueden terminar en COMMIT: CRUD y asistente (crear, generar, borrar los creados)
const RUTAS_ESCRITURA = /^\/(crud\/[a-z0-9_]+(\/\d+)?|asistente\/(crear|generar|creados))\/?$/;

/**
 * Con SOLO_LECTURA=true se puede simular todo (transacción + ROLLBACK, se ven los
 * triggers y los errores reales), pero "confirmar" se rechaza antes de tocar MySQL.
 */
export const soloLectura: RequestHandler = (req, res, next) => {
  if (!config.SOLO_LECTURA || req.method === 'GET') return next();
  if (!RUTAS_ESCRITURA.test(req.path)) return next();
  const modo = (req.body as { modo?: unknown } | undefined)?.modo;
  if (modo === 'simular') return next();
  res.status(403).json({
    error:
      'Esta es la versión online, en solo lectura: puedes simular (se ejecuta en MySQL y se deshace con ROLLBACK), pero no guardar cambios. Para probar el CRUD completo, clona el repositorio y arranca la app en local.',
    codigo: 'SOLO_LECTURA',
  });
};

/**
 * Límite sencillo por IP en memoria (ventana fija de 1 minuto). Basta para una sola
 * instancia del backend; protege a MySQL de alguien que lance consultas en bucle.
 */
export function limitePeticiones(): RequestHandler {
  const max = config.LIMITE_PETICIONES_MIN;
  const contadores = new Map<string, { inicio: number; n: number }>();
  let ultimaLimpieza = Date.now();

  return (req, res, next) => {
    if (max <= 0) return next();
    const ahora = Date.now();
    if (ahora - ultimaLimpieza > 5 * 60_000) {
      for (const [ip, c] of contadores) if (ahora - c.inicio > 60_000) contadores.delete(ip);
      ultimaLimpieza = ahora;
    }
    const ip = req.ip ?? 'desconocida';
    let c = contadores.get(ip);
    if (!c || ahora - c.inicio > 60_000) {
      c = { inicio: ahora, n: 0 };
      contadores.set(ip, c);
    }
    c.n++;
    if (c.n > max) {
      const espera = Math.ceil((c.inicio + 60_000 - ahora) / 1000);
      res.setHeader('Retry-After', String(espera));
      res.status(429).json({ error: `Demasiadas peticiones seguidas. Espera ${espera} s y vuelve a intentarlo.`, codigo: 429 });
      return;
    }
    next();
  };
}
