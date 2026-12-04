import { Router } from 'express';
import { z } from 'zod';
import { ejecutarLectura } from '../db.js';
import { consultas, DIA_DEFECTO, DIA_MAX, DIA_MIN } from '../queries/registro.js';
import { conCache } from '../services/cache.js';
import { senalCliente } from './consultas.js';

/**
 * Datos de la página de inicio (la presentación). Solo lectura con app_ro, parámetros
 * validados con zod, SQL fijo con ? y caché en memoria.
 *  - /salidas  → panel de salidas de 01 · El proyecto (vuelos reales de un aeropuerto)
 *  - /mapa     → red de rutas con vuelos para el mapa de 06 · Las consultas
 *  - /escalas  → Q06 (la misma ejecución y caché que /api/consultas/q06) con cada tramo resuelto
 */
export const rutasPresentacion = Router();

const iata = z
  .string()
  .regex(/^[A-Za-z]{3}$/, 'Código IATA de 3 letras')
  .transform((s) => s.toUpperCase());

// ---------------------------------------------------------------------------------------
// Panel de salidas
// ---------------------------------------------------------------------------------------

export const SQL_SALIDAS = `SELECT v.numero_vuelo,
       v.salida_prevista,
       v.salida_real,
       v.estado,
       TIMESTAMPDIFF(MINUTE, v.salida_prevista, v.salida_real) AS retraso_min,
       ad.codigo_iata AS destino_iata,
       ad.ciudad      AS destino_ciudad,
       pe.codigo      AS puerta,
       ao.zona_horaria AS zona_origen
FROM vuelo v
JOIN ruta r        ON r.id_ruta = v.id_ruta
JOIN aeropuerto ao ON ao.id_aeropuerto = r.id_aeropuerto_origen
JOIN aeropuerto ad ON ad.id_aeropuerto = r.id_aeropuerto_destino
LEFT JOIN puerta_embarque pe ON pe.id_puerta = v.id_puerta
WHERE ao.codigo_iata = ?
  AND v.salida_prevista >= ?
ORDER BY v.salida_prevista, v.numero_vuelo
LIMIT ?`;

// Por defecto: Atlanta (el aeropuerto con más salidas) el 15-01-2026 (DIA_DEFECTO) desde las 08:00 de Atlanta
// (13:00 UTC). Es el mismo aeropuerto y día que usa Q06 por defecto.
const esquemaSalidas = z
  .object({
    aeropuerto: iata.default('ATL'),
    desde: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, 'Formato AAAA-MM-DD HH:MM (UTC)')
      .refine((d) => d.slice(0, 10) >= DIA_MIN && d.slice(0, 10) <= DIA_MAX, `Entre ${DIA_MIN} y ${DIA_MAX}`)
      .default(`${DIA_DEFECTO} 13:00`),
    limite: z.coerce.number().int().min(8).max(96).default(48),
  })
  .strict();

rutasPresentacion.get('/salidas', async (req, res) => {
  const p = esquemaSalidas.parse(req.query);
  const valores = [p.aeropuerto, `${p.desde}:00`, p.limite];
  const { valor, desdeCache } = await conCache(
    `presentacion:salidas:${JSON.stringify(valores)}`,
    30 * 60_000,
    (signal) => ejecutarLectura(SQL_SALIDAS, valores, { timeoutMs: 15_000, signal }),
    senalCliente(req, res),
  );
  res.json({
    aeropuerto: p.aeropuerto,
    desde: p.desde,
    zona: valor.filas[0]?.zona_origen ?? null,
    vuelos: valor.filas.map((f) => ({
      vuelo: String(f.numero_vuelo),
      salida_prevista: String(f.salida_prevista),
      estado: String(f.estado),
      retraso_min: f.retraso_min == null ? null : Number(f.retraso_min),
      destino_iata: String(f.destino_iata),
      destino_ciudad: String(f.destino_ciudad),
      puerta: f.puerta == null ? null : String(f.puerta),
    })),
    ms: Math.round(valor.ms),
    desdeCache,
    sql: SQL_SALIDAS,
  });
});

// ---------------------------------------------------------------------------------------
// Mapa de rutas
// ---------------------------------------------------------------------------------------

export const SQL_MAPA_AEROPUERTOS = `SELECT a.codigo_iata, a.ciudad, a.latitud, a.longitud,
       SUM(t.salidas) AS salidas, SUM(t.llegadas) AS llegadas
FROM (
    SELECT r.id_aeropuerto_origen AS id_aeropuerto, COUNT(*) AS salidas, 0 AS llegadas
    FROM vuelo v JOIN ruta r ON r.id_ruta = v.id_ruta
    GROUP BY r.id_aeropuerto_origen
    UNION ALL
    SELECT r.id_aeropuerto_destino, 0, COUNT(*)
    FROM vuelo v JOIN ruta r ON r.id_ruta = v.id_ruta
    GROUP BY r.id_aeropuerto_destino
) t
JOIN aeropuerto a ON a.id_aeropuerto = t.id_aeropuerto
GROUP BY a.id_aeropuerto, a.codigo_iata, a.ciudad, a.latitud, a.longitud
ORDER BY salidas DESC`;

export const SQL_MAPA_RUTAS = `SELECT ao.codigo_iata AS origen, ad.codigo_iata AS destino, COUNT(*) AS vuelos
FROM vuelo v
JOIN ruta r        ON r.id_ruta = v.id_ruta
JOIN aeropuerto ao ON ao.id_aeropuerto = r.id_aeropuerto_origen
JOIN aeropuerto ad ON ad.id_aeropuerto = r.id_aeropuerto_destino
GROUP BY r.id_ruta, ao.codigo_iata, ad.codigo_iata
ORDER BY vuelos DESC`;

rutasPresentacion.get('/mapa', async (req, res) => {
  z.object({}).strict().parse(req.query);
  const { valor, desdeCache } = await conCache(
    'presentacion:mapa',
    60 * 60_000,
    async (signal) => {
      const aeropuertos = await ejecutarLectura(SQL_MAPA_AEROPUERTOS, [], { timeoutMs: 60_000, signal });
      const rutas = await ejecutarLectura(SQL_MAPA_RUTAS, [], { timeoutMs: 60_000, signal });
      return { aeropuertos, rutas };
    },
    senalCliente(req, res),
  );
  res.json({
    // [iata, ciudad, latitud, longitud, salidas, llegadas]
    aeropuertos: valor.aeropuertos.filas.map((f) => [
      String(f.codigo_iata),
      String(f.ciudad),
      Number(f.latitud),
      Number(f.longitud),
      Number(f.salidas),
      Number(f.llegadas),
    ]),
    // [origen, destino, vuelos]
    rutas: valor.rutas.filas.map((f) => [String(f.origen), String(f.destino), Number(f.vuelos)]),
    ms: Math.round(valor.aeropuertos.ms + valor.rutas.ms),
    desdeCache,
    sql: { aeropuertos: SQL_MAPA_AEROPUERTOS, rutas: SQL_MAPA_RUTAS },
  });
});

// ---------------------------------------------------------------------------------------
// Q06 con los tramos resueltos (para dibujar origen → escala → destino)
// ---------------------------------------------------------------------------------------

export const SQL_TRAMOS = `SELECT v.numero_vuelo, ao.codigo_iata AS origen, ad.codigo_iata AS destino
FROM vuelo v
JOIN ruta r        ON r.id_ruta = v.id_ruta
JOIN aeropuerto ao ON ao.id_aeropuerto = r.id_aeropuerto_origen
JOIN aeropuerto ad ON ad.id_aeropuerto = r.id_aeropuerto_destino
WHERE v.numero_vuelo IN (?)
  AND v.estado <> 'cancelado'
  AND v.salida_prevista >= ?
  AND v.salida_prevista <  ? + INTERVAL 2 DAY`;

rutasPresentacion.get('/escalas', async (req, res) => {
  const def = consultas.get('q06')!;
  const params = def.esquema.parse(req.query); // { aeropuerto, dia }, validado igual que en /api/consultas/q06
  const valores = def.valores(params);
  const signal = senalCliente(req, res);
  // misma clave que /api/consultas/q06: si una ya la ha ejecutado, la otra sale de la caché
  const q06 = await conCache(
    `${def.id}:${JSON.stringify(valores)}`,
    def.cacheTtlMs,
    (s) => ejecutarLectura(def.sql, valores, { timeoutMs: def.timeoutMs, signal: s }),
    signal,
  );
  const origen = String(valores[0]);
  const dia = String(valores[1]);
  const filas = q06.valor.filas.map((f) => ({
    destino: String(f.destino),
    tramos: Number(f.tramos),
    vuelos: String(f.vuelos).split(' > '),
    duracion_min: Number(f.duracion_min),
  }));
  const numeros = [...new Set(filas.flatMap((f) => f.vuelos))];
  const tramos = numeros.length
    ? await conCache(
        `presentacion:tramos:${dia}:${numeros.join(',')}`,
        def.cacheTtlMs,
        (s) => ejecutarLectura(SQL_TRAMOS, [numeros, dia, dia], { timeoutMs: 15_000, signal: s }),
        signal,
      )
    : null;
  const conocidos = (tramos?.valor.filas ?? []).map((t) => ({ vuelo: String(t.numero_vuelo), origen: String(t.origen), destino: String(t.destino) }));
  const busca = (vuelo: string, o: string, d?: string) =>
    conocidos.find((t) => t.vuelo === vuelo && t.origen === o && (d === undefined || t.destino === d));

  const itinerarios = filas.map((f) => {
    if (f.tramos === 1) return { ...f, escala: null as string | null };
    const t1 = busca(f.vuelos[0], origen);
    const t2 = t1 ? busca(f.vuelos[1], t1.destino, f.destino) : undefined;
    return { ...f, escala: t2 ? t1!.destino : null };
  });

  res.json({
    origen,
    dia: dia.slice(0, 10),
    itinerarios,
    ms: Math.round(q06.valor.ms + (tramos?.valor.ms ?? 0)),
    desdeCache: q06.desdeCache,
  });
});
