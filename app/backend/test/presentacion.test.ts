// Pruebas de /api/presentacion/* (panel de salidas, mapa de rutas y Q06 con escalas)
// contra la base real con el usuario app_ro de app/backend/.env.
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { crearApp } from '../src/app.js';
import { cerrarPools } from '../src/db.js';

const app = crearApp();
afterAll(async () => {
  await cerrarPools();
});
const get = (ruta: string) => request(app).get(ruta);

describe('PR1 · panel de salidas', () => {
  it('devuelve vuelos reales de ATL ordenados por salida, con su zona horaria', async () => {
    const r = await get('/api/presentacion/salidas');
    expect(r.status).toBe(200);
    expect(r.body.aeropuerto).toBe('ATL');
    expect(r.body.zona).toBe('America/New_York');
    expect(r.body.vuelos).toHaveLength(48);
    const salidas = r.body.vuelos.map((v: { salida_prevista: string }) => v.salida_prevista);
    expect([...salidas].sort()).toEqual(salidas);
    expect(salidas[0] >= '2026-01-15 13:00:00').toBe(true);
    for (const v of r.body.vuelos) {
      expect(v.destino_iata).toMatch(/^[A-Z0-9]{3}$/);
      expect(['aterrizado', 'retrasado', 'cancelado']).toContain(v.estado);
    }
  });

  it('acepta otro aeropuerto y límite, y valida los parámetros', async () => {
    const r = await get('/api/presentacion/salidas?aeropuerto=den&limite=8&desde=2026-01-20%2015:00');
    expect(r.status).toBe(200);
    expect(r.body.aeropuerto).toBe('DEN');
    expect(r.body.vuelos).toHaveLength(8);
    expect((await get('/api/presentacion/salidas?aeropuerto=XX1')).status).toBe(400);
    expect((await get('/api/presentacion/salidas?limite=500')).status).toBe(400);
    expect((await get('/api/presentacion/salidas?desde=2025-06-01%2010:00')).status).toBe(400);
    expect((await get('/api/presentacion/salidas?otro=1')).status).toBe(400);
  });
});

describe('PR2 · mapa de rutas', () => {
  it('rutas y aeropuertos con vuelos; las rutas suman todos los vuelos', async () => {
    const r = await get('/api/presentacion/mapa');
    expect(r.status).toBe(200);
    const vuelos = r.body.rutas.reduce((s: number, x: [string, string, number]) => s + x[2], 0);
    const cifras = await get('/api/proyecto/cifras');
    const totalVuelo = cifras.body.tablas.find((t: { tabla: string }) => t.tabla === 'vuelo').filas;
    expect(vuelos).toBe(totalVuelo);
    const salidas = r.body.aeropuertos.reduce((s: number, a: unknown[]) => s + Number(a[4]), 0);
    const llegadas = r.body.aeropuertos.reduce((s: number, a: unknown[]) => s + Number(a[5]), 0);
    expect(salidas).toBe(totalVuelo);
    expect(llegadas).toBe(totalVuelo);
    expect(r.body.aeropuertos[0][0]).toBe('ATL'); // el que más salidas tiene
  });

  it('no admite parámetros', async () => {
    expect((await get('/api/presentacion/mapa?x=1')).status).toBe(400);
  });
});

describe('PR3 · Q06 con escalas', () => {
  it('mismas filas que /api/consultas/q06 y cada escala resuelta enlaza los dos vuelos', async () => {
    const [e, q] = await Promise.all([get('/api/presentacion/escalas'), get('/api/consultas/q06')]);
    expect(e.status).toBe(200);
    expect(q.status).toBe(200);
    expect(e.body.origen).toBe('ATL');
    expect(e.body.dia).toBe('2026-01-15');
    expect(e.body.itinerarios.map((i: { destino: string }) => i.destino)).toEqual(q.body.filas.map((f: { destino: string }) => f.destino));
    for (const it of e.body.itinerarios) {
      if (it.tramos === 2) {
        expect(it.escala).toMatch(/^[A-Z0-9]{3}$/);
        expect(it.escala).not.toBe('ATL');
        expect(it.escala).not.toBe(it.destino);
      } else expect(it.escala).toBeNull();
    }
  }, 60_000);

  it('valida los parámetros igual que Q06', async () => {
    expect((await get('/api/presentacion/escalas?dia=2025-12-01')).status).toBe(400);
  });
});
