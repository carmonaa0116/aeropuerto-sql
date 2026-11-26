import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { vaciarCache } from '../services/cache.js';
import {
  FECHA_MAX,
  FECHA_MIN,
  MARCA,
  MAX_GENERAR,
  REFERENCIA,
  aMs,
  borrarCreados,
  buscarAeronaves,
  buscarPuertasPistas,
  buscarTripulacion,
  cargarAerolineas,
  cargarAeronave,
  cargarRuta,
  crearVuelo,
  deMs,
  duracionPropuesta,
  ejecutorLectura,
  generarVuelos,
  listarCreados,
  necesarios,
  type ConsultaVista,
} from '../services/asistente.js';
import { ErrorPeticion } from '../services/explorador.js';
import { senalCliente } from './consultas.js';
import { COPIA } from './crud.js';

export const rutasAsistente = Router();

// ------------------------------------------------------------------
// Validación de entradas (zod)
// ------------------------------------------------------------------
const id = z.number().int().positive().max(2_147_483_647);
const fecha = z
  .string()
  .max(25)
  .refine((t) => aMs(t) !== null, 'Fecha y hora no válidas (AAAA-MM-DD HH:MM, UTC)')
  .transform((t) => deMs(aMs(t)!))
  .refine((t) => t >= FECHA_MIN && t <= FECHA_MAX, `Fuera del rango admitido (${FECHA_MIN.slice(0, 10)} a ${FECHA_MAX.slice(0, 10)})`);
const modo = z.enum(['simular', 'confirmar']);

/** Llegada posterior a la salida y vuelo de 20 h como mucho */
function problemaHoras(salida: string, llegada: string): string | null {
  const d = (aMs(llegada)! - aMs(salida)!) / 60_000;
  if (d <= 0) return 'La llegada debe ser posterior a la salida (CHECK chk_vuelo_horas)';
  if (d > 20 * 60) return 'Un vuelo de más de 20 h no es razonable';
  return null;
}
const horas = <T extends { salida_prevista: string; llegada_prevista: string }>(o: T, ctx: z.RefinementCtx) => {
  const p = problemaHoras(o.salida_prevista, o.llegada_prevista);
  if (p) ctx.addIssue({ code: 'custom', path: ['llegada_prevista'], message: p });
};

const cuerpoRuta = z.object({ id_ruta: id, salida_prevista: fecha, llegada_prevista: fecha.optional() }).strict();
const baseHoras = z.object({ id_ruta: id, salida_prevista: fecha, llegada_prevista: fecha });
const cuerpoAeronaves = baseHoras.extend({ id_aerolinea: id }).strict().superRefine(horas);
const cuerpoRecursos = baseHoras.strict().superRefine(horas);
const cuerpoTripulacion = baseHoras.extend({ id_aeronave: id }).strict().superRefine(horas);
const tripulante = z.object({ id_empleado: id, funcion: z.enum(['comandante', 'copiloto', 'jefe_cabina', 'tcp']) }).strict();
const cuerpoCrear = baseHoras
  .extend({
    id_aeronave: id,
    id_puerta: id.nullable(),
    id_pista: id.nullable(),
    tripulacion: z.array(tripulante).min(1).max(12),
    modo,
  })
  .strict()
  .superRefine(horas);
const cuerpoGenerar = z
  .object({
    id_ruta: id,
    salida_prevista: fecha,
    id_aerolinea: id.nullable().default(null),
    n: z.number().int().min(1).max(MAX_GENERAR),
    separacion_min: z.number().int().min(5).max(24 * 60).default(60),
    modo,
  })
  .strict();
const cuerpoBorrar = z.object({ modo, confirmacion: z.string().max(40).optional() }).strict();

export const CONFIRMACION_BORRAR = 'BORRAR';

const trasCommit = (final: string) => {
  if (final === 'COMMIT') vaciarCache();
};

// ------------------------------------------------------------------
// GET /api/asistente -> reglas, marca de los vuelos, límites y copia de seguridad
// ------------------------------------------------------------------
rutasAsistente.get('/', (_req, res) => {
  res.json({
    marca: MARCA,
    maxGenerar: MAX_GENERAR,
    fechas: { min: FECHA_MIN, max: FECHA_MAX },
    referencia: REFERENCIA,
    rwConfigurado: !!config.DB_RW_PASSWORD,
    usuario: config.DB_RW_USER,
    confirmacionBorrar: CONFIRMACION_BORRAR,
    copia: COPIA,
  });
});

// ------------------------------------------------------------------
// Pasos 1-4: solo lectura (app_ro)
// ------------------------------------------------------------------
rutasAsistente.post('/ruta', async (req, res) => {
  const c = cuerpoRuta.parse(req.body);
  const ej = ejecutorLectura(senalCliente(req, res));
  const consultas: ConsultaVista[] = [];
  const ruta = await cargarRuta(ej, c.id_ruta, consultas);
  const duracion = duracionPropuesta(ruta);
  const llegada = c.llegada_prevista ?? deMs(aMs(c.salida_prevista)! + duracion.minutos * 60_000);
  const problema = problemaHoras(c.salida_prevista, llegada);
  if (problema) throw new ErrorPeticion('Horas no válidas', [{ campo: 'llegada_prevista', mensaje: problema }]);
  const aerolineas = await cargarAerolineas(ej, ruta, consultas);
  res.json({ ruta, duracion, salida_prevista: c.salida_prevista, llegada_prevista: llegada, aerolineas, consultas });
});

rutasAsistente.post('/aeronaves', async (req, res) => {
  const c = cuerpoAeronaves.parse(req.body);
  const ej = ejecutorLectura(senalCliente(req, res));
  const consultas: ConsultaVista[] = [];
  await cargarRuta(ej, c.id_ruta, consultas);
  const r = await buscarAeronaves(
    ej,
    { id_ruta: c.id_ruta, salida: c.salida_prevista, llegada: c.llegada_prevista, id_aerolinea: c.id_aerolinea, limite: 20, conFlota: true },
    consultas,
  );
  res.json({ ...r, consultas: consultas.slice(1) });
});

rutasAsistente.post('/recursos', async (req, res) => {
  const c = cuerpoRecursos.parse(req.body);
  const ej = ejecutorLectura(senalCliente(req, res));
  const consultas: ConsultaVista[] = [];
  await cargarRuta(ej, c.id_ruta, consultas);
  const r = await buscarPuertasPistas(ej, { id_ruta: c.id_ruta, salida: c.salida_prevista, llegada: c.llegada_prevista, limite: 300 }, consultas);
  res.json({ ...r, consultas: consultas.slice(1) });
});

rutasAsistente.post('/tripulacion', async (req, res) => {
  const c = cuerpoTripulacion.parse(req.body);
  const ej = ejecutorLectura(senalCliente(req, res));
  const consultas: ConsultaVista[] = [];
  const aeronave = await cargarAeronave(ej, c.id_aeronave, consultas);
  const nec = necesarios(Number(aeronave.tripulantes_cabina));
  const r = await buscarTripulacion(
    ej,
    { salida: c.salida_prevista, llegada: c.llegada_prevista, id_aerolinea: aeronave.id_aerolinea, porRol: Math.max(12, nec.tcp + 4), conPlantilla: true },
    consultas,
  );
  res.json({ aeronave, necesarios: nec, ...r, consultas });
});

// ------------------------------------------------------------------
// Paso 5 y generación automática: app_rw, en transacción
// ------------------------------------------------------------------
rutasAsistente.post('/crear', async (req, res) => {
  const c = cuerpoCrear.parse(req.body);
  const r = await crearVuelo({
    id_ruta: c.id_ruta,
    salida: c.salida_prevista,
    llegada: c.llegada_prevista,
    id_aeronave: c.id_aeronave,
    id_puerta: c.id_puerta,
    id_pista: c.id_pista,
    tripulacion: c.tripulacion,
    modo: c.modo,
  });
  if (r.resultado === 'ok') trasCommit(r.final);
  res.json(r);
});

rutasAsistente.post('/generar', async (req, res) => {
  const c = cuerpoGenerar.parse(req.body);
  const r = await generarVuelos({
    id_ruta: c.id_ruta,
    salida: c.salida_prevista,
    id_aerolinea: c.id_aerolinea,
    n: c.n,
    separacion_min: c.separacion_min,
    modo: c.modo,
  });
  if (r.creados > 0) trasCommit(r.final);
  res.json(r);
});

// ------------------------------------------------------------------
// Vuelos del asistente: listar y borrar
// ------------------------------------------------------------------
rutasAsistente.get('/creados', async (req, res) => {
  res.json(await listarCreados(senalCliente(req, res)));
});

rutasAsistente.delete('/creados', async (req, res) => {
  const c = cuerpoBorrar.parse(req.body ?? {});
  if (c.modo === 'confirmar' && c.confirmacion !== CONFIRMACION_BORRAR) {
    throw new ErrorPeticion('Falta la confirmación del borrado', [
      { campo: 'confirmacion', mensaje: `Para borrar de verdad escribe exactamente ${CONFIRMACION_BORRAR}` },
    ]);
  }
  const r = await borrarCreados(c.modo);
  if (r.resultado === 'ok' && r.vuelos > 0) trasCommit(r.final);
  res.json(r);
});
