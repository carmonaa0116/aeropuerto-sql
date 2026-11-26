// Fase 6: asistente de creación de vuelos y generación automática (P9).
// Datos de prueba: vuelos con la marca del asistente (IATA + 'A' + 4 cifras) el 15-01-2026 en JFK → LAX.
// Todo lo que se confirma se borra al final con DELETE /api/asistente/creados y se comprueba con COUNT(*).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { crearApp } from '../src/app.js';
import { cerrarPools, ejecutarLectura } from '../src/db.js';
import { aMs, deMs, validarTripulacion, type InfoAeronave } from '../src/services/asistente.js';

type Cuerpo = Record<string, any>;
const app = crearApp();

const uno = async (sql: string, v: unknown[] = []): Promise<Cuerpo> => (await ejecutarLectura(sql, v, { timeoutMs: 30_000 })).filas[0];
async function contar() {
  const f = await uno('SELECT (SELECT COUNT(*) FROM vuelo) AS vuelo, (SELECT COUNT(*) FROM tripulacion_vuelo) AS tripulacion_vuelo');
  return { vuelo: Number(f.vuelo), tripulacion_vuelo: Number(f.tripulacion_vuelo) };
}
const post = (ruta: string, cuerpo: Cuerpo) => request(app).post(`/api/asistente/${ruta}`).send(cuerpo);
const MARCA = /^[A-Z0-9]{2}A\d{4}$/;

let idRuta: number;
const SALIDA = '2026-01-15 14:00:00';
let paso1: Cuerpo;
let base: Cuerpo; // id_ruta + horas
let paso2: Cuerpo;
let paso3: Cuerpo;
let paso4: Cuerpo;
let aeronave: Cuerpo;
let tripulacion: { id_empleado: number; funcion: string }[];
let puertaLibre: number | null;
let pistaLibre: number | null;
let previosDelAsistente = 0;

/** Tripulación por defecto a partir de los candidatos del paso 4 */
function elegir(p4: Cuerpo) {
  const c = p4.candidatos as Cuerpo[];
  const tcp = c.filter((x) => x.rol === 'tcp').slice(0, p4.necesarios.tcp);
  return [
    { id_empleado: c.find((x) => x.rol === 'piloto')!.id_empleado, funcion: 'comandante' },
    { id_empleado: c.find((x) => x.rol === 'copiloto')!.id_empleado, funcion: 'copiloto' },
    ...tcp.map((x, k) => ({ id_empleado: x.id_empleado, funcion: k === 0 ? 'jefe_cabina' : 'tcp' })),
  ];
}

beforeAll(async () => {
  idRuta = Number(
    (
      await uno(`SELECT r.id_ruta FROM ruta r
                   JOIN aeropuerto o ON o.id_aeropuerto = r.id_aeropuerto_origen
                   JOIN aeropuerto d ON d.id_aeropuerto = r.id_aeropuerto_destino
                  WHERE o.codigo_iata = 'JFK' AND d.codigo_iata = 'LAX'`)
    ).id_ruta,
  );
  previosDelAsistente = (await request(app).get('/api/asistente/creados')).body.vuelos.length;
});

afterAll(async () => {
  await cerrarPools();
});

describe('Fase 6 · catálogo y validación (nada llega a MySQL)', () => {
  it('GET /api/asistente describe la marca, los límites y las cifras de referencia', async () => {
    const r = await request(app).get('/api/asistente');
    expect(r.status).toBe(200);
    expect(r.body.marca.ejemplo).toMatch(MARCA);
    expect(r.body.maxGenerar).toBe(10);
    expect(r.body.referencia).toEqual({ vuelo: 355006, tripulacion_vuelo: 1927914 });
  });

  it('fechas: formato, fecha inexistente, rango y llegada anterior a la salida', async () => {
    expect((await post('ruta', { id_ruta: idRuta, salida_prevista: '15/01/2026 14:00' })).status).toBe(400);
    expect((await post('ruta', { id_ruta: idRuta, salida_prevista: '2026-02-30 10:00' })).status).toBe(400);
    expect((await post('ruta', { id_ruta: idRuta, salida_prevista: '1999-01-01 10:00' })).status).toBe(400);
    const r = await post('ruta', { id_ruta: idRuta, salida_prevista: SALIDA, llegada_prevista: '2026-01-15 13:00' });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body.detalle)).toMatch(/posterior/);
  });

  it('rechaza claves extra, ids como texto e intentos de inyección', async () => {
    expect((await post('ruta', { id_ruta: idRuta, salida_prevista: SALIDA, sql: 'DROP TABLE vuelo' })).status).toBe(400);
    expect((await post('ruta', { id_ruta: "1 OR 1=1", salida_prevista: SALIDA })).status).toBe(400);
    expect((await post('aeronaves', { id_ruta: idRuta, salida_prevista: SALIDA, llegada_prevista: "2026-01-15 20:00'; DELETE FROM vuelo; --", id_aerolinea: 1 })).status).toBe(400);
    expect((await post('generar', { id_ruta: idRuta, salida_prevista: SALIDA, n: 11, modo: 'simular' })).status).toBe(400);
    expect((await post('generar', { id_ruta: idRuta, salida_prevista: SALIDA, n: 1, modo: 'commit' })).status).toBe(400);
  });

  it('ruta inexistente: 404', async () => {
    const r = await post('ruta', { id_ruta: 2_000_000_000, salida_prevista: SALIDA });
    expect(r.status).toBe(404);
  });

  it('reglas de la tripulación (sin base de datos)', () => {
    const av = { id_aerolinea: 1, aerolinea_iata: 'XX', matricula: 'N1', capacidad_total: 180, tripulantes_cabina: 4 } as InfoAeronave;
    const emp = [
      { id_empleado: 1, nombre: 'A', apellidos: 'A', rol: 'piloto', id_aerolinea: 1 },
      { id_empleado: 2, nombre: 'B', apellidos: 'B', rol: 'copiloto', id_aerolinea: 1 },
      { id_empleado: 3, nombre: 'C', apellidos: 'C', rol: 'tcp', id_aerolinea: 1 },
      { id_empleado: 4, nombre: 'D', apellidos: 'D', rol: 'tcp', id_aerolinea: 2 },
    ];
    const bien = [
      { id_empleado: 1, funcion: 'comandante' as const },
      { id_empleado: 2, funcion: 'copiloto' as const },
      { id_empleado: 3, funcion: 'jefe_cabina' as const },
    ];
    const errores = validarTripulacion(bien, emp, av);
    expect(errores.map((e) => e.mensaje).join()).toMatch(/hacen falta 4 tripulantes de cabina/);
    const mal = validarTripulacion([{ id_empleado: 2, funcion: 'comandante' }, { id_empleado: 4, funcion: 'tcp' }], emp, av);
    const texto = mal.map((e) => e.mensaje).join(' | ');
    expect(texto).toMatch(/no puede ir de comandante/);
    expect(texto).toMatch(/otra aerolínea/);
    expect(texto).toMatch(/exactamente 1 copiloto/);
  });

  it('fechas UTC: ida y vuelta sin zona horaria', () => {
    expect(deMs(aMs('2026-01-15T14:00')!)).toBe('2026-01-15 14:00:00');
    expect(aMs('2026-13-01 10:00')).toBeNull();
  });
});

describe('Fase 6 · pasos 1-4 (solo lectura, app_ro)', () => {
  it('paso 1: ruta, duración media del historial y aerolíneas que la vuelan primero', async () => {
    const r = await post('ruta', { id_ruta: idRuta, salida_prevista: '2026-01-15T14:00' });
    expect(r.status).toBe(200);
    paso1 = r.body;
    expect(paso1.ruta.origen).toBe('JFK');
    expect(paso1.ruta.destino).toBe('LAX');
    expect(paso1.duracion.fuente).toBe('historial');
    expect(paso1.duracion.minutos).toBeGreaterThan(240);
    expect(aMs(paso1.llegada_prevista)! - aMs(paso1.salida_prevista)!).toBe(paso1.duracion.minutos * 60_000);
    expect(paso1.aerolineas.length).toBeGreaterThan(0);
    const v = paso1.aerolineas.map((a: Cuerpo) => a.vuelos_ruta);
    expect([...v].sort((a, b) => b - a)).toEqual(v);
    expect(paso1.consultas[0].texto).toMatch(/AVG\(TIMESTAMPDIFF/);
    base = { id_ruta: idRuta, salida_prevista: paso1.salida_prevista, llegada_prevista: paso1.llegada_prevista };
  });

  it('paso 2: aeronaves libres con NOT EXISTS y embudo de la flota que cuadra', async () => {
    const r = await post('aeronaves', { ...base, id_aerolinea: paso1.aerolineas[0].id_aerolinea });
    expect(r.status).toBe(200);
    paso2 = r.body;
    const f = paso2.flota;
    expect(f.no_operativas + f.sin_autonomia + f.con_vuelo_solapado + f.en_mantenimiento + f.libres).toBe(f.flota);
    expect(paso2.aeronaves.length).toBeGreaterThan(0);
    expect(paso2.aeronaves[0].libres_total).toBe(f.libres);
    expect(paso2.consultas.map((c: Cuerpo) => c.texto).join()).toMatch(/NOT EXISTS/);
    aeronave = paso2.aeronaves[0];
    // Comprobación independiente: ninguna aeronave propuesta tiene un vuelo solapado
    const ids = paso2.aeronaves.map((a: Cuerpo) => a.id_aeronave);
    const choque = await uno(
      `SELECT COUNT(*) AS n FROM vuelo v WHERE v.id_aeronave IN (?) AND v.estado <> 'cancelado'
          AND v.salida_prevista < ? AND v.llegada_prevista > ?`,
      [ids, base.llegada_prevista, base.salida_prevista],
    );
    expect(Number(choque.n)).toBe(0);
  });

  it('paso 3: puertas y pistas del origen, libres primero', async () => {
    const r = await post('recursos', base);
    expect(r.status).toBe(200);
    paso3 = r.body;
    expect(paso3.puertas.length).toBeGreaterThan(0);
    expect(paso3.pistas.length).toBeGreaterThan(0);
    const libres = paso3.puertas.map((p: Cuerpo) => p.ocupada_por === null);
    expect(libres.indexOf(false) === -1 || libres.lastIndexOf(true) < libres.indexOf(false)).toBe(true);
    puertaLibre = paso3.puertas.find((p: Cuerpo) => !p.ocupada_por)?.id_puerta ?? null;
    pistaLibre = paso3.pistas.find((p: Cuerpo) => !p.ocupada_por)?.id_pista ?? null;
  });

  it('paso 4: tripulación libre por rol (ROW_NUMBER) y tripulantes de cabina según plazas', async () => {
    const r = await post('tripulacion', { ...base, id_aeronave: aeronave.id_aeronave });
    expect(r.status).toBe(200);
    paso4 = r.body;
    expect(paso4.necesarios.tcp).toBe(Math.max(2, Math.ceil(aeronave.capacidad_total / 50)));
    for (const rol of ['piloto', 'copiloto', 'tcp']) {
      expect(paso4.candidatos.filter((c: Cuerpo) => c.rol === rol).length).toBeGreaterThan(0);
      expect(paso4.plantilla[rol]).toBeGreaterThan(0);
    }
    expect(paso4.consultas.map((c: Cuerpo) => c.texto).join()).toMatch(/ROW_NUMBER\(\) OVER \(PARTITION BY c\.rol/);
    tripulacion = elegir(paso4);
  });
});

describe('Fase 6 · paso 5 en modo simular (ROLLBACK)', () => {
  it('el vuelo pasa los triggers, recibe un número con la marca y no deja rastro', async () => {
    const antes = await contar();
    const r = await post('crear', { ...base, id_aeronave: aeronave.id_aeronave, id_puerta: puertaLibre, id_pista: pistaLibre, tripulacion, modo: 'simular' });
    expect(r.status).toBe(200);
    expect(r.body.resultado).toBe('ok');
    expect(r.body.final).toBe('ROLLBACK');
    expect(r.body.numero_vuelo).toMatch(MARCA);
    expect(r.body.vuelo.estado).toBe('programado');
    expect(r.body.tripulacion.length).toBe(tripulacion.length);
    expect(r.body.pasos.map((p: Cuerpo) => p.sql).join('\n')).toMatch(/INSERT INTO tripulacion_vuelo/);
    expect(await contar()).toEqual(antes);
  });

  it('puerta ocupada: error real de trg_vuelo_bi / sp_validar_puerta', async () => {
    const ocupada = paso3.puertas.find((p: Cuerpo) => p.ocupada_por);
    if (!ocupada) return; // a esa hora no hay ninguna ocupada (no pasa con los datos del proyecto)
    const r = await post('crear', { ...base, id_aeronave: aeronave.id_aeronave, id_puerta: ocupada.id_puerta, id_pista: null, tripulacion, modo: 'simular' });
    expect(r.body.resultado).toBe('error');
    expect(r.body.error.errno).toBe(1644);
    expect(r.body.error.mensaje).toBe(`Solape de puerta con el vuelo ${ocupada.ocupada_por}`);
    expect(r.body.error.origen.nombre).toBe('sp_validar_puerta');
    expect(r.body.fallo).toMatch(/INSERT INTO vuelo/);
  });

  it('aeronave ocupada: error real de sp_validar_aeronave', async () => {
    const ocupada = await uno(
      `SELECT v.id_aeronave, v.numero_vuelo FROM vuelo v JOIN aeronave a ON a.id_aeronave = v.id_aeronave
        WHERE a.id_aerolinea = ? AND v.estado <> 'cancelado' AND a.estado = 'operativa'
          AND v.salida_prevista < ? AND v.llegada_prevista > ?
          AND NOT EXISTS (SELECT 1 FROM mantenimiento m WHERE m.id_aeronave = a.id_aeronave)
        ORDER BY v.id_vuelo LIMIT 1`,
      [paso1.aerolineas[0].id_aerolinea, base.llegada_prevista, base.salida_prevista],
    );
    const r = await post('crear', { ...base, id_aeronave: ocupada.id_aeronave, id_puerta: null, id_pista: null, tripulacion, modo: 'simular' });
    expect(r.body.resultado, JSON.stringify(r.body.detalle)).toBe('error');
    expect(r.body.error.errno).toBe(1644);
    expect(r.body.error.mensaje).toMatch(/^La aeronave ya esta en el vuelo /);
  });

  it('tripulante sin descanso: error real de trg_tripulacion_bi / sp_validar_descanso', async () => {
    // Un comandante de la misma aerolínea que vuela a esa hora
    const ocupado = await uno(
      `SELECT t.id_empleado, v.numero_vuelo FROM vuelo v
         JOIN tripulacion_vuelo t ON t.id_vuelo = v.id_vuelo AND t.funcion = 'comandante'
         JOIN empleado e ON e.id_empleado = t.id_empleado
        WHERE e.id_aerolinea = ? AND v.estado <> 'cancelado'
          AND v.salida_prevista BETWEEN ? - INTERVAL 1 HOUR AND ? + INTERVAL 1 HOUR
        ORDER BY v.id_vuelo LIMIT 1`,
      [paso1.aerolineas[0].id_aerolinea, base.salida_prevista, base.salida_prevista],
    );
    const trip = tripulacion.map((t) => (t.funcion === 'comandante' ? { ...t, id_empleado: Number(ocupado.id_empleado) } : t));
    const r = await post('crear', { ...base, id_aeronave: aeronave.id_aeronave, id_puerta: null, id_pista: null, tripulacion: trip, modo: 'simular' });
    expect(r.body.resultado).toBe('error');
    expect(r.body.error.errno).toBe(1644);
    expect(r.body.error.mensaje).toMatch(/^Descanso insuficiente: choca con el vuelo /);
    expect(r.body.error.origen.nombre).toBe('sp_validar_descanso');
    expect(r.body.fallo).toMatch(/tripulacion_vuelo: .* como comandante/);
  });

  it('reglas del asistente: rol que no corresponde y TCP insuficientes -> 400 sin insertar', async () => {
    const sinTcp = tripulacion.filter((t) => t.funcion !== 'tcp');
    const cambiado = sinTcp.map((t) => (t.funcion === 'copiloto' ? { ...t, funcion: 'comandante' } : t));
    const r = await post('crear', { ...base, id_aeronave: aeronave.id_aeronave, id_puerta: null, id_pista: null, tripulacion: cambiado, modo: 'simular' });
    expect(r.status).toBe(400);
    const texto = JSON.stringify(r.body.detalle);
    expect(texto).toMatch(/no puede ir de comandante/);
    expect(texto).toMatch(/tripulantes de cabina/);
  });

  it('generar 3 en simular: un SAVEPOINT por vuelo, recursos distintos y ROLLBACK final', async () => {
    const antes = await contar();
    const r = await post('generar', { id_ruta: idRuta, salida_prevista: SALIDA, n: 3, separacion_min: 20, modo: 'simular' });
    expect(r.status).toBe(200);
    expect(r.body.final).toBe('ROLLBACK');
    expect(r.body.vuelos).toHaveLength(3);
    expect(r.body.creados).toBe(3);
    const numeros = r.body.vuelos.map((v: Cuerpo) => v.numero_vuelo);
    expect(new Set(numeros).size).toBe(3);
    // Con 20 min de separación y vuelos de horas, la aeronave y la tripulación no se pueden repetir
    expect(new Set(r.body.vuelos.map((v: Cuerpo) => v.aeronave.id_aeronave)).size).toBe(3);
    const personas = r.body.vuelos.flatMap((v: Cuerpo) => v.tripulacion.map((t: Cuerpo) => t.id_empleado));
    expect(new Set(personas).size).toBe(personas.length);
    const sql = r.body.pasos.map((p: Cuerpo) => p.sql).join('\n');
    expect(sql).toMatch(/SAVEPOINT vuelo_1/);
    expect(sql).toMatch(/RELEASE SAVEPOINT vuelo_3/);
    expect(await contar()).toEqual(antes);
  });

  it('generar con una aerolínea que no puede operar la ruta: 409 explicado', async () => {
    const sinTripulacion = await uno(
      `SELECT l.id_aerolinea FROM aerolinea l
        WHERE NOT EXISTS (SELECT 1 FROM empleado e WHERE e.id_aerolinea = l.id_aerolinea AND e.rol = 'piloto')
        ORDER BY l.id_aerolinea LIMIT 1`,
    );
    const r = await post('generar', { id_ruta: idRuta, salida_prevista: SALIDA, id_aerolinea: Number(sinTripulacion.id_aerolinea), n: 1, modo: 'simular' });
    expect(r.status).toBe(409);
    expect(r.body.error).toMatch(/no puede operar JFK → LAX/);
  });
});

describe('Fase 6 · confirmar: aparecen en el explorador y se borran sin dejar rastro', () => {
  it('asistente + generación automática con COMMIT, explorador y borrado', async (ctx) => {
    if (previosDelAsistente > 0) {
      console.warn(`Hay ${previosDelAsistente} vuelos del asistente creados a mano: no se prueba el ciclo con COMMIT para no borrarlos.`);
      ctx.skip();
    }
    const antes = await contar();

    // 1) Vuelo del asistente paso a paso, recalculado para que no choque con nada
    const p4 = (await post('tripulacion', { ...base, id_aeronave: aeronave.id_aeronave })).body;
    const creado = await post('crear', {
      ...base,
      id_aeronave: aeronave.id_aeronave,
      id_puerta: puertaLibre,
      id_pista: pistaLibre,
      tripulacion: elegir(p4),
      modo: 'confirmar',
    });
    expect(creado.body.resultado, JSON.stringify(creado.body.error)).toBe('ok');
    expect(creado.body.final).toBe('COMMIT');

    // 2) Uno generado automáticamente una hora después
    const gen = await post('generar', { id_ruta: idRuta, salida_prevista: '2026-01-15 15:00', n: 1, modo: 'confirmar' });
    expect(gen.body.final).toBe('COMMIT');
    expect(gen.body.creados).toBe(1);

    const despues = await contar();
    expect(despues.vuelo).toBe(antes.vuelo + 2);
    expect(despues.tripulacion_vuelo).toBe(antes.tripulacion_vuelo + creado.body.tripulacion.length + gen.body.vuelos[0].tripulacion.length);

    // 3) Los dos salen en el explorador (filtro por número de vuelo)
    for (const numero of [creado.body.numero_vuelo, gen.body.vuelos[0].numero_vuelo]) {
      const e = await request(app)
        .post('/api/explorador/vuelo/filas')
        .send({ filtros: [{ columna: 'numero_vuelo', op: 'igual', valor: numero }] });
      expect(e.status).toBe(200);
      expect(e.body.filas.map((f: Cuerpo) => f.numero_vuelo)).toContain(numero);
    }
    const lista = await request(app).get('/api/asistente/creados');
    expect(lista.body.vuelos).toHaveLength(2);

    // 4) Borrar exige confirmación; simular no borra; confirmar deja las cifras como antes
    expect((await request(app).delete('/api/asistente/creados').send({ modo: 'confirmar' })).status).toBe(400);
    const sim = await request(app).delete('/api/asistente/creados').send({ modo: 'simular' });
    expect(sim.body.vuelos).toBe(2);
    expect(sim.body.final).toBe('ROLLBACK');
    expect((await contar()).vuelo).toBe(antes.vuelo + 2);
    const b = await request(app).delete('/api/asistente/creados').send({ modo: 'confirmar', confirmacion: 'BORRAR' });
    expect(b.body.resultado).toBe('ok');
    expect(b.body.final).toBe('COMMIT');
    expect(b.body.vuelos).toBe(2);
    expect(await contar()).toEqual(antes);
    expect((await request(app).get('/api/asistente/creados')).body.vuelos).toHaveLength(0);
  });
});
