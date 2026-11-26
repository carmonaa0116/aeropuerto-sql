import mysql, { type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { ejecutarLectura, rwPool, sqlLimiteTiempo } from '../db.js';
import { CIFRAS_REFERENCIA } from './cordura.js';
import { esErrorMySQL, traducirError, type ErrorTraducido, type ModoEscritura, type PasoTransaccion } from './crud.js';
import { ErrorPeticion, tablaMeta } from './explorador.js';

/**
 * Asistente de creación de vuelos (fase 6, P9).
 *
 * Los pasos 1-4 solo leen (app_ro) y repiten en SQL las mismas reglas que los
 * triggers de sql/01 y sql/03, para proponer recursos que el trigger va a aceptar:
 *   aeronave  sin vuelo solapado (horas previstas) ni mantenimiento en ese horario  (sp_validar_aeronave)
 *   puerta    ocupada de salida-45 min a salida+10 min, del aeropuerto de origen   (sp_validar_puerta)
 *   pista     salidas separadas >= 2 min, del aeropuerto de origen                 (sp_validar_pista)
 *   tripulación  ocupa de salida-60 min a llegada+45 min                          (sp_validar_descanso)
 * El paso 5 inserta con app_rw en una transacción: quien decide al final son los triggers.
 *
 * Reglas propias del asistente (los triggers no las comprueban; sí verificar_aeropuerto.sql):
 *   - aeronave operativa y con autonomía >= distancia de la ruta
 *   - tripulación de la misma aerolínea que la aeronave; función según el rol
 *     (piloto -> comandante, copiloto -> copiloto, tcp -> jefe_cabina / tcp)
 *   - tripulantes de cabina = GREATEST(2, CEIL(plazas / 50)): la regla que siguen los datos generados
 *   - numero_vuelo = IATA de la aerolínea + 'A' + 4 cifras (marca de los vuelos del asistente)
 */

export const MAX_GENERAR = 10;
export const FUNCION_ROL = { comandante: 'piloto', copiloto: 'copiloto', jefe_cabina: 'tcp', tcp: 'tcp' } as const;
export type Funcion = keyof typeof FUNCION_ROL;
export type Rol = 'piloto' | 'copiloto' | 'tcp';
export const ROLES: Rol[] = ['piloto', 'copiloto', 'tcp'];

/** Marca de los vuelos del asistente. Los del BTS son IATA + 1-4 cifras, así que no coinciden nunca. */
export const MARCA = {
  descripcion: "IATA de la aerolínea + 'A' + 4 cifras",
  ejemplo: 'AAA0001',
  like: '__A____',
  regexp: '^[A-Z0-9]{2}A[0-9]{4}$',
};
const SQL_ES_DEL_ASISTENTE = `v.numero_vuelo LIKE '${MARCA.like}' AND v.numero_vuelo REGEXP '${MARCA.regexp}'`;

// ------------------------------------------------------------------
// Fechas (UTC, sin zona: tal cual las guarda DATETIME)
// ------------------------------------------------------------------
export const RE_FECHA_HORA = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;
export const FECHA_MIN = '2025-01-01 00:00:00';
export const FECHA_MAX = '2027-12-31 23:59:59';

/** 'YYYY-MM-DD HH:MM[:SS]' -> milisegundos UTC, o null si la fecha no existe */
export function aMs(texto: string): number | null {
  const m = RE_FECHA_HORA.exec(texto.trim());
  if (!m) return null;
  const [a, mes, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '00'].map(Number);
  if (h > 23 || mi > 59 || s > 59) return null;
  const ms = Date.UTC(a, mes - 1, d, h, mi, s);
  const f = new Date(ms);
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return ms;
}
export const deMs = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const MINUTO = 60_000;

// ------------------------------------------------------------------
// Lectura con SQL visible
// ------------------------------------------------------------------
export interface ConsultaVista {
  titulo: string;
  texto: string; // con ?
  valores: unknown[];
  conValores: string;
  ms: number;
  filas: number;
}

type Ejecutor = (sql: string, valores: unknown[]) => Promise<{ filas: Record<string, unknown>[]; ms: number }>;

/** Lectura con app_ro, límite de tiempo y cancelación (pasos 1-4) */
export const ejecutorLectura =
  (signal?: AbortSignal): Ejecutor =>
  async (sql, valores) => {
    const r = await ejecutarLectura(sql, valores, { timeoutMs: 15_000, signal });
    return { filas: r.filas, ms: r.ms };
  };

async function consultar(ej: Ejecutor, titulo: string, sql: string, valores: unknown[], vistas: ConsultaVista[]) {
  const r = await ej(sql, valores);
  vistas.push({ titulo, texto: sql, valores, conValores: mysql.format(sql, valores as never[]), ms: Math.round(r.ms * 10) / 10, filas: r.filas.length });
  return r.filas;
}

// ------------------------------------------------------------------
// Paso 1: ruta, duración típica y aerolíneas que pueden operarla
// ------------------------------------------------------------------
export interface InfoRuta {
  id_ruta: number;
  distancia_km: number;
  id_origen: number;
  origen: string;
  origen_nombre: string;
  origen_ciudad: string;
  id_destino: number;
  destino: string;
  destino_nombre: string;
  destino_ciudad: string;
  vuelos: number;
  duracion_media_min: number | null;
  duracion_min: number | null;
  duracion_max: number | null;
}

export const SQL_RUTA = `SELECT r.id_ruta, r.distancia_km,
       o.id_aeropuerto AS id_origen, o.codigo_iata AS origen, o.nombre AS origen_nombre, o.ciudad AS origen_ciudad,
       d.id_aeropuerto AS id_destino, d.codigo_iata AS destino, d.nombre AS destino_nombre, d.ciudad AS destino_ciudad,
       COUNT(v.id_vuelo) AS vuelos,
       ROUND(AVG(TIMESTAMPDIFF(MINUTE, v.salida_prevista, v.llegada_prevista))) AS duracion_media_min,
       MIN(TIMESTAMPDIFF(MINUTE, v.salida_prevista, v.llegada_prevista)) AS duracion_min,
       MAX(TIMESTAMPDIFF(MINUTE, v.salida_prevista, v.llegada_prevista)) AS duracion_max
  FROM ruta r
  JOIN aeropuerto o ON o.id_aeropuerto = r.id_aeropuerto_origen
  JOIN aeropuerto d ON d.id_aeropuerto = r.id_aeropuerto_destino
  LEFT JOIN vuelo v ON v.id_ruta = r.id_ruta AND v.estado <> 'cancelado'
 WHERE r.id_ruta = ?
 GROUP BY r.id_ruta, r.distancia_km, o.id_aeropuerto, o.codigo_iata, o.nombre, o.ciudad,
          d.id_aeropuerto, d.codigo_iata, d.nombre, d.ciudad`;

/** Aerolíneas con pilotos, copilotos, TCP y alguna aeronave operativa con autonomía suficiente; primero las que ya vuelan la ruta */
export const SQL_AEROLINEAS = `SELECT l.id_aerolinea, l.codigo_iata, l.nombre, COALESCE(op.vuelos, 0) AS vuelos_ruta
  FROM aerolinea l
  LEFT JOIN (SELECT a.id_aerolinea, COUNT(*) AS vuelos
               FROM vuelo v JOIN aeronave a ON a.id_aeronave = v.id_aeronave
              WHERE v.id_ruta = ?
              GROUP BY a.id_aerolinea) op ON op.id_aerolinea = l.id_aerolinea
 WHERE EXISTS (SELECT 1 FROM empleado e WHERE e.id_aerolinea = l.id_aerolinea AND e.rol = 'piloto')
   AND EXISTS (SELECT 1 FROM empleado e WHERE e.id_aerolinea = l.id_aerolinea AND e.rol = 'copiloto')
   AND EXISTS (SELECT 1 FROM empleado e WHERE e.id_aerolinea = l.id_aerolinea AND e.rol = 'tcp')
   AND EXISTS (SELECT 1 FROM aeronave a JOIN modelo_aeronave m ON m.id_modelo = a.id_modelo
                WHERE a.id_aerolinea = l.id_aerolinea AND a.estado = 'operativa' AND m.autonomia_km >= ?)
 ORDER BY vuelos_ruta DESC, l.codigo_iata`;

export interface Aerolinea {
  id_aerolinea: number;
  codigo_iata: string;
  nombre: string;
  vuelos_ruta: number;
}

/** Duración propuesta: la media de los vuelos de la ruta; sin historial, distancia a 800 km/h + 30 min, redondeado a 5 min */
export function duracionPropuesta(r: InfoRuta): { minutos: number; fuente: 'historial' | 'distancia' } {
  if (r.duracion_media_min && r.vuelos > 0) return { minutos: Number(r.duracion_media_min), fuente: 'historial' };
  return { minutos: Math.max(30, Math.round(((r.distancia_km / 800) * 60 + 30) / 5) * 5), fuente: 'distancia' };
}

export async function cargarRuta(ej: Ejecutor, idRuta: number, vistas: ConsultaVista[]): Promise<InfoRuta> {
  const [r] = await consultar(ej, 'Ruta y duración típica', SQL_RUTA, [idRuta], vistas);
  if (!r) throw new ErrorPeticion(`No existe la ruta ${idRuta}`, [{ campo: 'id_ruta', mensaje: 'Elige una ruta del buscador' }], 404);
  return r as unknown as InfoRuta;
}

export async function cargarAerolineas(ej: Ejecutor, ruta: InfoRuta, vistas: ConsultaVista[]): Promise<Aerolinea[]> {
  const filas = await consultar(ej, 'Aerolíneas que pueden operarla', SQL_AEROLINEAS, [ruta.id_ruta, ruta.distancia_km], vistas);
  return filas as unknown as Aerolinea[];
}

// ------------------------------------------------------------------
// Parámetros como CTE de una fila: el SQL se lee igual que el trigger (p.salida, p.llegada...)
// ------------------------------------------------------------------
const CTE_P = `WITH p AS (
  SELECT CAST(? AS DATETIME) AS salida, CAST(? AS DATETIME) AS llegada,
         r.id_aeropuerto_origen AS origen, r.distancia_km, ? AS aerolinea
    FROM ruta r WHERE r.id_ruta = ?
)`;
const valoresP = (salida: string, llegada: string, idAerolinea: number | null, idRuta: number) => [salida, llegada, idAerolinea ?? 0, idRuta];

// ------------------------------------------------------------------
// Paso 2: aeronaves libres
// ------------------------------------------------------------------
const VUELO_SOLAPADO = `SELECT 1 FROM vuelo v
                      WHERE v.id_aeronave = a.id_aeronave AND v.estado <> 'cancelado'
                        AND v.salida_prevista > p.salida - INTERVAL 2 DAY
                        AND v.salida_prevista < p.llegada AND v.llegada_prevista > p.salida`;
const EN_MANTENIMIENTO = `SELECT 1 FROM mantenimiento mt
                      WHERE mt.id_aeronave = a.id_aeronave AND mt.fecha_inicio < p.llegada
                        AND COALESCE(mt.fecha_fin, '9999-12-31 23:59:59') > p.salida`;

/** Embudo de la flota: cuántas aeronaves de la aerolínea quedan fuera y por qué */
export const SQL_FLOTA = `${CTE_P}
SELECT COUNT(*) AS flota,
       SUM(a.estado <> 'operativa') AS no_operativas,
       SUM(a.estado = 'operativa' AND m.autonomia_km < p.distancia_km) AS sin_autonomia,
       SUM(a.estado = 'operativa' AND m.autonomia_km >= p.distancia_km
           AND EXISTS (${VUELO_SOLAPADO})) AS con_vuelo_solapado,
       SUM(a.estado = 'operativa' AND m.autonomia_km >= p.distancia_km
           AND NOT EXISTS (${VUELO_SOLAPADO})
           AND EXISTS (${EN_MANTENIMIENTO})) AS en_mantenimiento,
       SUM(a.estado = 'operativa' AND m.autonomia_km >= p.distancia_km
           AND NOT EXISTS (${VUELO_SOLAPADO})
           AND NOT EXISTS (${EN_MANTENIMIENTO})) AS libres
  FROM aeronave a
  CROSS JOIN p
  JOIN modelo_aeronave m ON m.id_modelo = a.id_modelo
 WHERE a.id_aerolinea = p.aerolinea`;

/**
 * Aeronaves libres. Primero las que están en el aeropuerto de origen (su último vuelo
 * anterior aterrizó allí): las matrículas del BTS son reales y encadenan así el 89 % de los vuelos.
 * Después, las que tienen al menos 45 min de escala desde esa llegada (preferencia, no regla:
 * el trigger solo exige que las horas previstas no se solapen).
 */
export const SQL_AERONAVES = `${CTE_P},
libres AS (
  SELECT a.id_aeronave, a.matricula, m.fabricante, m.nombre AS modelo, m.capacidad_total, m.autonomia_km,
         (SELECT v.id_vuelo FROM vuelo v
           WHERE v.id_aeronave = a.id_aeronave AND v.estado <> 'cancelado' AND v.salida_prevista < p.salida
           ORDER BY v.salida_prevista DESC LIMIT 1) AS id_ultimo_vuelo
    FROM aeronave a
    CROSS JOIN p
    JOIN modelo_aeronave m ON m.id_modelo = a.id_modelo
   WHERE a.id_aerolinea = p.aerolinea
     AND a.estado = 'operativa'
     AND m.autonomia_km >= p.distancia_km
     AND NOT EXISTS (${VUELO_SOLAPADO})
     AND NOT EXISTS (${EN_MANTENIMIENTO})
)
SELECT l.id_aeronave, l.matricula, l.fabricante, l.modelo, l.capacidad_total, l.autonomia_km,
       u.numero_vuelo AS ultimo_vuelo, d.codigo_iata AS ultimo_destino, u.llegada_prevista AS ultima_llegada,
       (r.id_aeropuerto_destino <=> p.origen) AS en_origen,
       TIMESTAMPDIFF(MINUTE, u.llegada_prevista, p.salida) AS escala_min,
       GREATEST(2, CEIL(l.capacidad_total / 50)) AS tripulantes_cabina,
       COUNT(*) OVER () AS libres_total
  FROM libres l
  CROSS JOIN p
  LEFT JOIN vuelo u ON u.id_vuelo = l.id_ultimo_vuelo
  LEFT JOIN ruta r ON r.id_ruta = u.id_ruta
  LEFT JOIN aeropuerto d ON d.id_aeropuerto = r.id_aeropuerto_destino
 ORDER BY en_origen DESC, COALESCE(escala_min >= 45, 0) DESC, u.llegada_prevista IS NULL, u.llegada_prevista DESC, l.id_aeronave
 LIMIT ?`;

export interface AeronaveLibre {
  id_aeronave: number;
  matricula: string;
  fabricante: string;
  modelo: string;
  capacidad_total: number;
  autonomia_km: number;
  ultimo_vuelo: string | null;
  ultimo_destino: string | null;
  ultima_llegada: string | null;
  en_origen: number;
  escala_min: number | null;
  tripulantes_cabina: number;
  libres_total: number;
}

export interface Flota {
  flota: number;
  no_operativas: number;
  sin_autonomia: number;
  con_vuelo_solapado: number;
  en_mantenimiento: number;
  libres: number;
}

export async function buscarAeronaves(
  ej: Ejecutor,
  a: { id_ruta: number; salida: string; llegada: string; id_aerolinea: number; limite: number; conFlota: boolean },
  vistas: ConsultaVista[],
): Promise<{ aeronaves: AeronaveLibre[]; flota: Flota | null }> {
  const v = valoresP(a.salida, a.llegada, a.id_aerolinea, a.id_ruta);
  const aeronaves = (await consultar(ej, 'Aeronaves libres (NOT EXISTS)', SQL_AERONAVES, [...v, a.limite], vistas)) as unknown as AeronaveLibre[];
  let flota: Flota | null = null;
  if (a.conFlota) {
    const [f] = await consultar(ej, 'Embudo de la flota', SQL_FLOTA, v, vistas);
    flota = Object.fromEntries(Object.entries(f ?? {}).map(([k, x]) => [k, Number(x ?? 0)])) as unknown as Flota;
  }
  return { aeronaves, flota };
}

// ------------------------------------------------------------------
// Paso 3: puertas y pistas del aeropuerto de origen
// ------------------------------------------------------------------
/** La misma ventana que sp_validar_puerta, con salida_real NULL (vuelo nuevo): [salida-45, salida+10] */
export const SQL_PUERTAS = `${CTE_P}
SELECT pu.id_puerta, te.nombre AS terminal, pu.codigo,
       (SELECT v.numero_vuelo FROM vuelo v
         WHERE v.id_puerta = pu.id_puerta AND v.estado <> 'cancelado'
           AND v.salida_prevista BETWEEN p.salida - INTERVAL 2 DAY AND p.salida + INTERVAL 2 DAY
           AND v.salida_prevista - INTERVAL 45 MINUTE < p.salida + INTERVAL 10 MINUTE
           AND GREATEST(v.salida_prevista, COALESCE(v.salida_real, v.salida_prevista)) + INTERVAL 10 MINUTE
               > p.salida - INTERVAL 45 MINUTE
         ORDER BY v.salida_prevista LIMIT 1) AS ocupada_por
  FROM puerta_embarque pu
  JOIN terminal te ON te.id_terminal = pu.id_terminal
  CROSS JOIN p
 WHERE te.id_aeropuerto = p.origen
 ORDER BY ocupada_por IS NOT NULL, te.nombre, pu.codigo
 LIMIT ?`;

/** La misma regla que sp_validar_pista: ninguna otra salida a menos de 2 minutos */
export const SQL_PISTAS = `${CTE_P}
SELECT pi.id_pista, pi.designacion, pi.longitud_m,
       (SELECT v.numero_vuelo FROM vuelo v
         WHERE v.id_pista = pi.id_pista AND v.estado <> 'cancelado'
           AND v.salida_prevista > p.salida - INTERVAL 2 MINUTE
           AND v.salida_prevista < p.salida + INTERVAL 2 MINUTE
         ORDER BY v.salida_prevista LIMIT 1) AS ocupada_por
  FROM pista pi
  CROSS JOIN p
 WHERE pi.id_aeropuerto = p.origen
 ORDER BY ocupada_por IS NOT NULL, pi.longitud_m DESC, pi.id_pista
 LIMIT ?`;

export interface PuertaRecurso {
  id_puerta: number;
  terminal: string;
  codigo: string;
  ocupada_por: string | null;
}
export interface PistaRecurso {
  id_pista: number;
  designacion: string;
  longitud_m: number;
  ocupada_por: string | null;
}

export async function buscarPuertasPistas(
  ej: Ejecutor,
  a: { id_ruta: number; salida: string; llegada: string; limite: number },
  vistas: ConsultaVista[],
): Promise<{ puertas: PuertaRecurso[]; pistas: PistaRecurso[] }> {
  const v = valoresP(a.salida, a.llegada, null, a.id_ruta);
  const puertas = (await consultar(ej, 'Puertas del aeropuerto de origen', SQL_PUERTAS, [...v, a.limite], vistas)) as unknown as PuertaRecurso[];
  const pistas = (await consultar(ej, 'Pistas del aeropuerto de origen', SQL_PISTAS, [...v, a.limite], vistas)) as unknown as PistaRecurso[];
  return { puertas, pistas };
}

// ------------------------------------------------------------------
// Paso 4: tripulación con descanso suficiente
// ------------------------------------------------------------------
export const SQL_AERONAVE = `SELECT a.id_aeronave, a.matricula, a.estado, a.id_aerolinea, l.codigo_iata AS aerolinea_iata,
       m.fabricante, m.nombre AS modelo, m.capacidad_total, m.autonomia_km,
       GREATEST(2, CEIL(m.capacidad_total / 50)) AS tripulantes_cabina
  FROM aeronave a
  JOIN modelo_aeronave m ON m.id_modelo = a.id_modelo
  JOIN aerolinea l ON l.id_aerolinea = a.id_aerolinea
 WHERE a.id_aeronave = ?`;

export interface InfoAeronave {
  id_aeronave: number;
  matricula: string;
  estado: string;
  id_aerolinea: number;
  aerolinea_iata: string;
  fabricante: string;
  modelo: string;
  capacidad_total: number;
  autonomia_km: number;
  tripulantes_cabina: number;
}

/**
 * Empleados libres por rol: la ventana de sp_validar_descanso en NOT EXISTS, y
 * ROW_NUMBER() por rol para quedarse con los primeros de cada uno en una sola consulta.
 */
export const SQL_TRIPULACION = `WITH p AS (SELECT CAST(? AS DATETIME) AS salida, CAST(? AS DATETIME) AS llegada, ? AS aerolinea),
candidatos AS (
  SELECT e.id_empleado, e.nombre, e.apellidos, e.rol, e.licencia
    FROM empleado e
    CROSS JOIN p
   WHERE e.id_aerolinea = p.aerolinea
     AND e.rol IN ('piloto', 'copiloto', 'tcp')
     AND NOT EXISTS (SELECT 1 FROM tripulacion_vuelo t
                       JOIN vuelo v ON v.id_vuelo = t.id_vuelo
                      WHERE t.id_empleado = e.id_empleado AND v.estado <> 'cancelado'
                        AND v.salida_prevista - INTERVAL 60 MINUTE < p.llegada + INTERVAL 45 MINUTE
                        AND COALESCE(v.llegada_real, v.llegada_prevista) + INTERVAL 45 MINUTE
                            > p.salida - INTERVAL 60 MINUTE)
),
ranking AS (
  SELECT c.*,
         ROW_NUMBER() OVER (PARTITION BY c.rol ORDER BY c.id_empleado) AS n,
         COUNT(*) OVER (PARTITION BY c.rol) AS libres
    FROM candidatos c
)
SELECT id_empleado, nombre, apellidos, rol, licencia, n, libres
  FROM ranking
 WHERE n <= ?
 ORDER BY FIELD(rol, 'piloto', 'copiloto', 'tcp'), n`;

export const SQL_PLANTILLA = `SELECT rol, COUNT(*) AS plantilla
  FROM empleado
 WHERE id_aerolinea = ? AND rol IN ('piloto', 'copiloto', 'tcp')
 GROUP BY rol`;

export interface Candidato {
  id_empleado: number;
  nombre: string;
  apellidos: string;
  rol: Rol;
  licencia: string | null;
  n: number;
  libres: number;
}

/** Tripulantes que hacen falta por rol para una aeronave */
export const necesarios = (cabina: number): Record<Rol, number> => ({ piloto: 1, copiloto: 1, tcp: cabina });

export async function cargarAeronave(ej: Ejecutor, idAeronave: number, vistas: ConsultaVista[]): Promise<InfoAeronave> {
  const [a] = await consultar(ej, 'Aeronave elegida (plazas y tripulantes de cabina)', SQL_AERONAVE, [idAeronave], vistas);
  if (!a) throw new ErrorPeticion(`No existe la aeronave ${idAeronave}`, [{ campo: 'id_aeronave', mensaje: 'Elige una aeronave del paso 2' }], 404);
  return a as unknown as InfoAeronave;
}

export async function buscarTripulacion(
  ej: Ejecutor,
  a: { salida: string; llegada: string; id_aerolinea: number; porRol: number; conPlantilla: boolean },
  vistas: ConsultaVista[],
): Promise<{ candidatos: Candidato[]; plantilla: Record<string, number> }> {
  const candidatos = (await consultar(
    ej,
    'Tripulación con descanso (NOT EXISTS + ROW_NUMBER)',
    SQL_TRIPULACION,
    [a.salida, a.llegada, a.id_aerolinea, a.porRol],
    vistas,
  )) as unknown as Candidato[];
  const plantilla: Record<string, number> = {};
  if (a.conPlantilla) {
    for (const f of await consultar(ej, 'Plantilla por rol', SQL_PLANTILLA, [a.id_aerolinea], vistas)) plantilla[String(f.rol)] = Number(f.plantilla);
  }
  return { candidatos, plantilla };
}

// ------------------------------------------------------------------
// Validación de la tripulación elegida (reglas que los triggers no comprueban)
// ------------------------------------------------------------------
export interface Tripulante {
  id_empleado: number;
  funcion: Funcion;
}

export const SQL_EMPLEADOS = `SELECT id_empleado, nombre, apellidos, rol, id_aerolinea
  FROM empleado
 WHERE id_empleado IN (?)`;

export function validarTripulacion(trip: Tripulante[], empleados: Record<string, unknown>[], aeronave: InfoAeronave): { campo: string; mensaje: string }[] {
  const errores: { campo: string; mensaje: string }[] = [];
  const porId = new Map(empleados.map((e) => [Number(e.id_empleado), e]));
  const vistos = new Set<number>();
  trip.forEach((t, i) => {
    const campo = `tripulacion.${i}`;
    if (vistos.has(t.id_empleado)) errores.push({ campo, mensaje: `El empleado ${t.id_empleado} está dos veces` });
    vistos.add(t.id_empleado);
    const e = porId.get(t.id_empleado);
    if (!e) return errores.push({ campo, mensaje: `No existe el empleado ${t.id_empleado}` });
    if (Number(e.id_aerolinea) !== Number(aeronave.id_aerolinea))
      errores.push({ campo, mensaje: `${e.nombre} ${e.apellidos} es de otra aerolínea que la aeronave (${aeronave.aerolinea_iata})` });
    if (e.rol !== FUNCION_ROL[t.funcion])
      errores.push({ campo, mensaje: `${e.nombre} ${e.apellidos} es ${String(e.rol)}: no puede ir de ${t.funcion} (hace falta rol ${FUNCION_ROL[t.funcion]})` });
  });
  const cuenta = (f: Funcion) => trip.filter((t) => t.funcion === f).length;
  for (const f of ['comandante', 'copiloto', 'jefe_cabina'] as const) {
    if (cuenta(f) !== 1) errores.push({ campo: 'tripulacion', mensaje: `Hace falta exactamente 1 ${f} (hay ${cuenta(f)})` });
  }
  const tcp = cuenta('tcp');
  const minTcp = aeronave.tripulantes_cabina - 1;
  if (tcp < minTcp)
    errores.push({
      campo: 'tripulacion',
      mensaje: `${aeronave.matricula} tiene ${aeronave.capacidad_total} plazas: hacen falta ${aeronave.tripulantes_cabina} tripulantes de cabina (jefe de cabina + ${minTcp} TCP) y hay ${tcp} TCP`,
    });
  return errores;
}

// ------------------------------------------------------------------
// Transacción con registro de pasos (app_rw)
// ------------------------------------------------------------------
class Transaccion {
  pasos: PasoTransaccion[] = [];
  abierta = false;
  constructor(public conn: PoolConnection) {}

  async paso<T>(sql: string, valores: unknown[] = []): Promise<T> {
    const texto = valores.length ? mysql.format(sql, valores as never[]) : sql;
    const t0 = performance.now();
    const ms = () => Math.round((performance.now() - t0) * 10) / 10;
    try {
      const [r] = await this.conn.query({ sql, values: valores });
      const res = r as ResultSetHeader | RowDataPacket[];
      this.pasos.push({ sql: texto, ms: ms(), filas: Array.isArray(res) ? res.length : res.affectedRows });
      return r as T;
    } catch (e) {
      this.pasos.push({ sql: texto, ms: ms(), errno: esErrorMySQL(e) ? e.errno : undefined });
      throw e;
    }
  }

  /** Ejecutor para reutilizar las consultas de los pasos 1-4 dentro de la transacción (ven lo ya insertado) */
  ejecutor(): Ejecutor {
    return async (sql, valores) => {
      const t0 = performance.now();
      const filas = await this.paso<RowDataPacket[]>(sql, valores);
      return { filas: filas.map((f) => ({ ...f })), ms: performance.now() - t0 };
    };
  }
}

async function conTransaccion<T>(fn: (tx: Transaccion) => Promise<T>): Promise<{ valor: T; tx: Transaccion }> {
  let pool;
  try {
    pool = rwPool();
  } catch {
    throw new ErrorPeticion('Falta DB_RW_PASSWORD en app/backend/.env: el asistente escribe con el usuario app_rw.', [], 503);
  }
  const tx = new Transaccion(await pool.getConnection());
  try {
    await tx.conn.query('SET SESSION innodb_lock_wait_timeout = 5');
    await tx.conn.query('SET SESSION sql_safe_updates = 1');
    await tx.conn.query(await sqlLimiteTiempo(15_000));
    await tx.paso('START TRANSACTION');
    tx.abierta = true;
    const valor = await fn(tx);
    return { valor, tx };
  } catch (e) {
    if (tx.abierta) {
      await tx.paso('ROLLBACK').catch(() => undefined);
      tx.abierta = false;
    }
    throw e;
  } finally {
    if (tx.abierta) tx.conn.destroy(); // no devolver al pool una conexión con la transacción a medias
    else tx.conn.release();
  }
}

async function terminar(tx: Transaccion, modo: ModoEscritura): Promise<'COMMIT' | 'ROLLBACK'> {
  const final = modo === 'confirmar' ? 'COMMIT' : 'ROLLBACK';
  await tx.paso(final);
  tx.abierta = false;
  return final;
}

const SQL_NUMERO = `SELECT CONCAT(?, 'A', LPAD(COALESCE(MAX(CAST(SUBSTRING(numero_vuelo, 4) AS UNSIGNED)), 0) + 1, 4, '0')) AS numero
  FROM vuelo
 WHERE numero_vuelo LIKE ?`;

export const SQL_INSERT_VUELO = `INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, id_puerta, id_pista,
                   salida_prevista, llegada_prevista, estado)
VALUES (?, ?, ?, ?, ?, ?, ?, 'programado')`;
export const SQL_INSERT_TRIPULANTE = 'INSERT INTO tripulacion_vuelo (id_vuelo, id_empleado, funcion) VALUES (?, ?, ?)';

const SQL_VUELO_CREADO = `SELECT v.*, CONCAT(o.codigo_iata, ' → ', d.codigo_iata) AS ruta, a.matricula,
       CONCAT(te.nombre, ' ', pu.codigo) AS puerta, pi.designacion AS pista
  FROM vuelo v
  JOIN ruta r ON r.id_ruta = v.id_ruta
  JOIN aeropuerto o ON o.id_aeropuerto = r.id_aeropuerto_origen
  JOIN aeropuerto d ON d.id_aeropuerto = r.id_aeropuerto_destino
  JOIN aeronave a ON a.id_aeronave = v.id_aeronave
  LEFT JOIN puerta_embarque pu ON pu.id_puerta = v.id_puerta
  LEFT JOIN terminal te ON te.id_terminal = pu.id_terminal
  LEFT JOIN pista pi ON pi.id_pista = v.id_pista
 WHERE v.id_vuelo = ?`;
const SQL_TRIPULACION_CREADA = `SELECT t.funcion, e.id_empleado, e.nombre, e.apellidos, e.rol
  FROM tripulacion_vuelo t JOIN empleado e ON e.id_empleado = t.id_empleado
 WHERE t.id_vuelo = ?
 ORDER BY FIELD(t.funcion, 'comandante', 'copiloto', 'jefe_cabina', 'tcp'), e.id_empleado`;

async function siguienteNumero(tx: Transaccion, iata: string): Promise<string> {
  if (!/^[A-Z0-9]{2}$/.test(iata)) throw new ErrorPeticion(`El IATA de la aerolínea (${iata}) no sirve para la marca del asistente`, [], 500);
  const [f] = await tx.paso<RowDataPacket[]>(SQL_NUMERO, [iata, `${iata}A%`]);
  const numero = String(f.numero);
  if (!/^[A-Z0-9]{2}A\d{4}$/.test(numero)) throw new ErrorPeticion(`No quedan números libres para ${iata} (${iata}A0001-${iata}A9999)`, [], 409);
  return numero;
}

/** Traduce el error de MySQL con los metadatos de la tabla donde falló */
async function traducir(e: unknown, tabla: 'vuelo' | 'tripulacion_vuelo'): Promise<ErrorTraducido> {
  if (!esErrorMySQL(e)) throw e;
  return traducirError(e, await tablaMeta(tabla), 'insertar');
}

// ------------------------------------------------------------------
// Paso 5: crear el vuelo elegido en el asistente
// ------------------------------------------------------------------
export interface PeticionCrear {
  id_ruta: number;
  salida: string;
  llegada: string;
  id_aeronave: number;
  id_puerta: number | null;
  id_pista: number | null;
  tripulacion: Tripulante[];
  modo: ModoEscritura;
}

export interface ResultadoCrear {
  modo: ModoEscritura;
  resultado: 'ok' | 'error';
  final: 'COMMIT' | 'ROLLBACK';
  id_vuelo: number | null;
  numero_vuelo: string | null;
  vuelo: Record<string, unknown> | null;
  tripulacion: Record<string, unknown>[];
  error: ErrorTraducido | null;
  fallo: string | null; // qué sentencia falló, en palabras
  insert: { texto: string; valores: unknown[]; conValores: string } | null;
  pasos: PasoTransaccion[];
  ms: number;
}

export async function crearVuelo(p: PeticionCrear): Promise<ResultadoCrear> {
  const t0 = performance.now();
  const salida: ResultadoCrear = {
    modo: p.modo,
    resultado: 'ok',
    final: 'ROLLBACK',
    id_vuelo: null,
    numero_vuelo: null,
    vuelo: null,
    tripulacion: [],
    error: null,
    fallo: null,
    insert: null,
    pasos: [],
    ms: 0,
  };
  let txRef: Transaccion | null = null;
  try {
    const { tx } = await conTransaccion(async (tx) => {
      txRef = tx;
      const ej = tx.ejecutor();
      const vistas: ConsultaVista[] = [];
      // 1) Reglas del asistente que los triggers no comprueban
      const ruta = await cargarRuta(ej, p.id_ruta, vistas);
      const aeronave = await cargarAeronave(ej, p.id_aeronave, vistas);
      const reglas: { campo: string; mensaje: string }[] = [];
      if (aeronave.estado !== 'operativa') reglas.push({ campo: 'id_aeronave', mensaje: `${aeronave.matricula} está ${aeronave.estado}` });
      if (aeronave.autonomia_km < ruta.distancia_km)
        reglas.push({ campo: 'id_aeronave', mensaje: `${aeronave.modelo} tiene ${aeronave.autonomia_km} km de autonomía y la ruta mide ${ruta.distancia_km} km` });
      const ids = p.tripulacion.map((t) => t.id_empleado);
      const empleados = ids.length ? await tx.paso<RowDataPacket[]>(SQL_EMPLEADOS, [ids]) : [];
      reglas.push(...validarTripulacion(p.tripulacion, empleados, aeronave));
      if (reglas.length) throw new ErrorPeticion('El vuelo no cumple las reglas del asistente (no se ha insertado nada)', reglas, 400);

      // 2) INSERT del vuelo: aquí deciden trg_vuelo_bi y sus sp_validar_*
      const numero = await siguienteNumero(tx, aeronave.aerolinea_iata);
      salida.numero_vuelo = numero;
      const valores = [numero, p.id_ruta, p.id_aeronave, p.id_puerta, p.id_pista, p.salida, p.llegada];
      salida.insert = { texto: SQL_INSERT_VUELO, valores, conValores: mysql.format(SQL_INSERT_VUELO, valores as never[]) };
      let r: ResultSetHeader;
      try {
        r = await tx.paso<ResultSetHeader>(SQL_INSERT_VUELO, valores);
      } catch (e) {
        salida.fallo = 'INSERT INTO vuelo (trg_vuelo_bi)';
        salida.error = await traducir(e, 'vuelo');
        throw e;
      }
      salida.id_vuelo = r.insertId;

      // 3) Tripulación: un INSERT por persona para saber quién choca (trg_tripulacion_bi)
      for (const t of p.tripulacion) {
        try {
          await tx.paso(SQL_INSERT_TRIPULANTE, [r.insertId, t.id_empleado, t.funcion]);
        } catch (e) {
          const e2 = empleados.find((x) => Number(x.id_empleado) === t.id_empleado);
          salida.fallo = `INSERT INTO tripulacion_vuelo: ${e2 ? `${e2.nombre} ${e2.apellidos}` : `empleado ${t.id_empleado}`} como ${t.funcion} (trg_tripulacion_bi)`;
          salida.error = await traducir(e, 'tripulacion_vuelo');
          throw e;
        }
      }

      // 4) Cómo queda dentro de la transacción
      const [v] = await tx.paso<RowDataPacket[]>(SQL_VUELO_CREADO, [r.insertId]);
      salida.vuelo = v ? { ...v } : null;
      salida.tripulacion = (await tx.paso<RowDataPacket[]>(SQL_TRIPULACION_CREADA, [r.insertId])).map((f) => ({ ...f }));
      salida.final = await terminar(tx, p.modo);
    });
    salida.pasos = tx.pasos;
  } catch (e) {
    salida.pasos = (txRef as Transaccion | null)?.pasos ?? [];
    if (!salida.error) throw e; // validación (400) u otros: los gestiona el middleware
    salida.resultado = 'error';
    salida.final = 'ROLLBACK';
  }
  salida.ms = Math.round(performance.now() - t0);
  return salida;
}

// ------------------------------------------------------------------
// Generación automática: N vuelos en una transacción, un SAVEPOINT por vuelo
// ------------------------------------------------------------------
export interface PeticionGenerar {
  id_ruta: number;
  salida: string; // primera salida
  id_aerolinea: number | null;
  n: number;
  separacion_min: number;
  modo: ModoEscritura;
}

export interface VueloGenerado {
  n: number;
  salida: string;
  llegada: string;
  resultado: 'creado' | 'omitido' | 'error';
  motivo: string | null;
  error: ErrorTraducido | null;
  id_vuelo: number | null;
  numero_vuelo: string | null;
  aeronave: { id_aeronave: number; matricula: string; modelo: string; en_origen: boolean } | null;
  puerta: { id_puerta: number; nombre: string } | null;
  pista: { id_pista: number; designacion: string } | null;
  tripulacion: { id_empleado: number; nombre: string; funcion: Funcion }[];
}

export interface ResultadoGenerar {
  modo: ModoEscritura;
  final: 'COMMIT' | 'ROLLBACK';
  aerolinea: Aerolinea;
  ruta: { id_ruta: number; origen: string; destino: string; distancia_km: number };
  duracion: { minutos: number; fuente: 'historial' | 'distancia' };
  creados: number;
  vuelos: VueloGenerado[];
  consultas: ConsultaVista[]; // las del primer vuelo, para "Ver SQL"
  pasos: PasoTransaccion[];
  ms: number;
}

const nombreDe = (c: { nombre: string; apellidos: string }) => `${c.nombre} ${c.apellidos}`;

export async function generarVuelos(p: PeticionGenerar): Promise<ResultadoGenerar> {
  const t0 = performance.now();
  // Ruta y aerolínea se leen antes (app_ro): no dependen de lo que se inserte
  const previas: ConsultaVista[] = [];
  const ro = ejecutorLectura();
  const ruta = await cargarRuta(ro, p.id_ruta, previas);
  const aerolineas = await cargarAerolineas(ro, ruta, previas);
  const aerolinea = p.id_aerolinea === null ? aerolineas[0] : aerolineas.find((a) => a.id_aerolinea === p.id_aerolinea);
  if (!aerolinea) {
    throw new ErrorPeticion(
      p.id_aerolinea === null
        ? `Ninguna aerolínea puede operar ${ruta.origen} → ${ruta.destino} (${ruta.distancia_km} km): hace falta tripulación y una aeronave operativa con autonomía suficiente`
        : `La aerolínea ${p.id_aerolinea} no puede operar ${ruta.origen} → ${ruta.destino}: le falta tripulación de algún rol o una aeronave operativa con ${ruta.distancia_km} km de autonomía`,
      [{ campo: 'id_aerolinea', mensaje: 'Elige otra aerolínea' }],
      409,
    );
  }
  const duracion = duracionPropuesta(ruta);
  const inicio = aMs(p.salida)!;

  const vuelos: VueloGenerado[] = [];
  let consultas: ConsultaVista[] = [...previas];
  const { valor: final, tx } = await conTransaccion(async (tx) => {
    const ej = tx.ejecutor();
    for (let i = 0; i < p.n; i++) {
      const sMs = inicio + i * p.separacion_min * MINUTO;
      const v: VueloGenerado = {
        n: i + 1,
        salida: deMs(sMs),
        llegada: deMs(sMs + duracion.minutos * MINUTO),
        resultado: 'omitido',
        motivo: null,
        error: null,
        id_vuelo: null,
        numero_vuelo: null,
        aeronave: null,
        puerta: null,
        pista: null,
        tripulacion: [],
      };
      vuelos.push(v);
      const vistas: ConsultaVista[] = [];
      const punto = `vuelo_${i + 1}`;
      await tx.paso(`SAVEPOINT ${punto}`);
      try {
        // Aeronave: la primera libre (prioridad: ya está en el origen)
        const { aeronaves } = await buscarAeronaves(
          ej,
          { id_ruta: p.id_ruta, salida: v.salida, llegada: v.llegada, id_aerolinea: aerolinea.id_aerolinea, limite: 1, conFlota: false },
          vistas,
        );
        const a = aeronaves[0];
        if (!a) {
          v.motivo = `${aerolinea.codigo_iata} no tiene ninguna aeronave operativa, con ${ruta.distancia_km} km de autonomía y sin vuelo ni mantenimiento entre ${v.salida} y ${v.llegada}.`;
          continue;
        }
        v.aeronave = { id_aeronave: a.id_aeronave, matricula: a.matricula, modelo: `${a.fabricante} ${a.modelo}`, en_origen: !!Number(a.en_origen) };

        // Puerta y pista: la primera libre; si no hay, NULL (está permitido y el trigger no valida NULL)
        const { puertas, pistas } = await buscarPuertasPistas(ej, { id_ruta: p.id_ruta, salida: v.salida, llegada: v.llegada, limite: 1 }, vistas);
        const pu = puertas.find((x) => !x.ocupada_por);
        const pi = pistas.find((x) => !x.ocupada_por);
        v.puerta = pu ? { id_puerta: pu.id_puerta, nombre: `${pu.terminal} ${pu.codigo}` } : null;
        v.pista = pi ? { id_pista: pi.id_pista, designacion: pi.designacion } : null;

        // Tripulación: los primeros libres de cada rol
        const nec = necesarios(Number(a.tripulantes_cabina));
        const { candidatos } = await buscarTripulacion(
          ej,
          { salida: v.salida, llegada: v.llegada, id_aerolinea: aerolinea.id_aerolinea, porRol: Math.max(...Object.values(nec)), conPlantilla: false },
          vistas,
        );
        const faltan = ROLES.filter((rol) => candidatos.filter((c) => c.rol === rol).length < nec[rol]).map(
          (rol) => `${rol}: ${candidatos.filter((c) => c.rol === rol).length} libres de ${nec[rol]} necesarios`,
        );
        if (faltan.length) {
          v.motivo = `No hay tripulación de ${aerolinea.codigo_iata} con descanso suficiente (${faltan.join('; ')}).`;
          continue;
        }
        const tcps = candidatos.filter((c) => c.rol === 'tcp').slice(0, nec.tcp);
        const elegidos: { c: Candidato; funcion: Funcion }[] = [
          { c: candidatos.find((c) => c.rol === 'piloto')!, funcion: 'comandante' },
          { c: candidatos.find((c) => c.rol === 'copiloto')!, funcion: 'copiloto' },
          ...tcps.map((c, k) => ({ c, funcion: (k === 0 ? 'jefe_cabina' : 'tcp') as Funcion })),
        ];
        v.tripulacion = elegidos.map(({ c, funcion }) => ({ id_empleado: c.id_empleado, nombre: nombreDe(c), funcion }));

        // INSERT: los triggers tienen la última palabra
        const numero = await siguienteNumero(tx, aerolinea.codigo_iata);
        v.numero_vuelo = numero;
        let tabla: 'vuelo' | 'tripulacion_vuelo' = 'vuelo';
        try {
          const r = await tx.paso<ResultSetHeader>(SQL_INSERT_VUELO, [numero, p.id_ruta, a.id_aeronave, v.puerta?.id_puerta ?? null, v.pista?.id_pista ?? null, v.salida, v.llegada]);
          v.id_vuelo = r.insertId;
          tabla = 'tripulacion_vuelo';
          for (const { c, funcion } of elegidos) await tx.paso(SQL_INSERT_TRIPULANTE, [r.insertId, c.id_empleado, funcion]);
          v.resultado = 'creado';
          await tx.paso(`RELEASE SAVEPOINT ${punto}`);
        } catch (e) {
          if (!esErrorMySQL(e)) throw e;
          // Se deshace solo este vuelo; los anteriores siguen en la transacción
          await tx.paso(`ROLLBACK TO SAVEPOINT ${punto}`);
          v.resultado = 'error';
          v.id_vuelo = null;
          v.error = await traducir(e, tabla);
          v.motivo = `MySQL rechazó el INSERT en ${tabla}.`;
        }
      } finally {
        if (i === 0) consultas = [...consultas, ...vistas];
      }
    }
    return terminar(tx, p.modo);
  });

  return {
    modo: p.modo,
    final,
    aerolinea,
    ruta: { id_ruta: ruta.id_ruta, origen: ruta.origen, destino: ruta.destino, distancia_km: ruta.distancia_km },
    duracion,
    creados: vuelos.filter((v) => v.resultado === 'creado').length,
    vuelos,
    consultas,
    pasos: tx.pasos,
    ms: Math.round(performance.now() - t0),
  };
}

// ------------------------------------------------------------------
// Vuelos del asistente: listar y borrar (para dejar la base como estaba)
// ------------------------------------------------------------------
export const SQL_CREADOS = `SELECT v.id_vuelo, v.numero_vuelo, CONCAT(o.codigo_iata, ' → ', d.codigo_iata) AS ruta,
       v.salida_prevista, v.llegada_prevista, v.estado, a.matricula,
       (SELECT COUNT(*) FROM tripulacion_vuelo t WHERE t.id_vuelo = v.id_vuelo) AS tripulantes
  FROM vuelo v
  JOIN ruta r ON r.id_ruta = v.id_ruta
  JOIN aeropuerto o ON o.id_aeropuerto = r.id_aeropuerto_origen
  JOIN aeropuerto d ON d.id_aeropuerto = r.id_aeropuerto_destino
  JOIN aeronave a ON a.id_aeronave = v.id_aeronave
 WHERE ${SQL_ES_DEL_ASISTENTE}
 ORDER BY v.id_vuelo
 LIMIT 500`;

export const SQL_RECUENTOS = `SELECT (SELECT COUNT(*) FROM vuelo) AS vuelo,
       (SELECT COUNT(*) FROM tripulacion_vuelo) AS tripulacion_vuelo`;

export const REFERENCIA = { vuelo: CIFRAS_REFERENCIA.vuelo, tripulacion_vuelo: CIFRAS_REFERENCIA.tripulacion_vuelo };

export async function listarCreados(signal?: AbortSignal) {
  const vistas: ConsultaVista[] = [];
  const ej = ejecutorLectura(signal);
  const vuelos = await consultar(ej, 'Vuelos del asistente', SQL_CREADOS, [], vistas);
  const [rec] = await consultar(ej, 'Recuentos', SQL_RECUENTOS, [], vistas);
  return {
    vuelos,
    recuentos: { vuelo: Number(rec.vuelo), tripulacion_vuelo: Number(rec.tripulacion_vuelo) },
    referencia: REFERENCIA,
    consultas: vistas,
  };
}

const SQL_IDS_CREADOS = `SELECT v.id_vuelo FROM vuelo v WHERE ${SQL_ES_DEL_ASISTENTE} ORDER BY v.id_vuelo LIMIT 500`;
const SQL_BLOQUEAR = 'SELECT id_vuelo FROM vuelo WHERE id_vuelo IN (?) FOR UPDATE';
const SQL_BORRAR_TRIPULACION = 'DELETE FROM tripulacion_vuelo WHERE id_vuelo IN (?)';
const SQL_BORRAR_VUELOS = `DELETE FROM vuelo WHERE id_vuelo IN (?) AND numero_vuelo REGEXP '${MARCA.regexp}'`;

export interface ResultadoBorrar {
  modo: ModoEscritura;
  resultado: 'ok' | 'error';
  final: 'COMMIT' | 'ROLLBACK';
  vuelos: number;
  tripulantes: number;
  error: ErrorTraducido | null;
  pasos: PasoTransaccion[];
  ms: number;
}

export async function borrarCreados(modo: ModoEscritura): Promise<ResultadoBorrar> {
  const t0 = performance.now();
  const salida: ResultadoBorrar = { modo, resultado: 'ok', final: 'ROLLBACK', vuelos: 0, tripulantes: 0, error: null, pasos: [], ms: 0 };
  let txRef: Transaccion | null = null;
  try {
    const { tx } = await conTransaccion(async (tx) => {
      txRef = tx;
      // Lectura sin bloquear (el LIKE recorre el índice entero); después se bloquean solo esas filas por PK
      const ids = (await tx.paso<RowDataPacket[]>(SQL_IDS_CREADOS)).map((f) => Number(f.id_vuelo));
      if (ids.length) {
        await tx.paso(SQL_BLOQUEAR, [ids]);
        try {
          salida.tripulantes = (await tx.paso<ResultSetHeader>(SQL_BORRAR_TRIPULACION, [ids])).affectedRows;
          salida.vuelos = (await tx.paso<ResultSetHeader>(SQL_BORRAR_VUELOS, [ids])).affectedRows;
        } catch (e) {
          if (esErrorMySQL(e)) salida.error = traducirError(e, await tablaMeta('vuelo'), 'borrar');
          throw e;
        }
      }
      salida.final = await terminar(tx, modo);
    });
    salida.pasos = tx.pasos;
  } catch (e) {
    salida.pasos = (txRef as Transaccion | null)?.pasos ?? [];
    if (!salida.error) throw e;
    salida.resultado = 'error';
    salida.final = 'ROLLBACK';
  }
  salida.ms = Math.round(performance.now() - t0);
  return salida;
}
