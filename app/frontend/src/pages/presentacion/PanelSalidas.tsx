import { esRespaldo } from '../../api/cliente';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SalidaPanel } from '../../api/tipos';
import { useMediaQuery, useReducedMotion } from '../../lib/movimiento';
import { PANEL_SALIDAS } from './contenido';
import { useSalidas } from './vivo';

/**
 * Panel de salidas de aeropuerto con letras que giran (split-flap), con vuelos REALES de la
 * tabla vuelo (GET /api/presentacion/salidas: ATL, 15-01-2026, desde las 08:00 de Atlanta).
 * - Cada 8 s pasa a la página siguiente; se para fuera de pantalla, con la pestaña oculta
 *   o con el botón de pausa (WCAG 2.2.2). Con reduced-motion no gira ni avanza solo.
 * - El giro se hace tocando textContent de cada celda en un rAF (sin re-render de React).
 * - Las celdas animadas son aria-hidden; los lectores de pantalla leen una tabla oculta.
 */

const FILAS = 8;
const CADA_MS = 8000;
const PASO_MS = 55;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

interface Columna {
  clave: 'hora' | 'vuelo' | 'destino' | 'puerta' | 'estado';
  titulo: string;
  ancho: number; // caracteres
}

const COLUMNAS: Columna[] = [
  { clave: 'hora', titulo: 'Hora', ancho: 5 },
  { clave: 'vuelo', titulo: 'Vuelo', ancho: 6 },
  { clave: 'destino', titulo: 'Destino', ancho: 15 },
  { clave: 'puerta', titulo: 'Puerta', ancho: 4 },
  { clave: 'estado', titulo: 'Estado', ancho: 12 },
];
const COLUMNAS_MOVIL: Columna[] = [
  { clave: 'hora', titulo: 'Hora', ancho: 5 },
  { clave: 'vuelo', titulo: 'Vuelo', ancho: 6 },
  { clave: 'destino', titulo: 'Dest.', ancho: 3 },
  { clave: 'estado', titulo: 'Estado', ancho: 9 },
];

type Tono = 'ok' | 'retraso' | 'cancelado';

/** Quita tildes y pasa a mayúsculas (los paneles de verdad no tienen tildes). */
const plano = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase();

function estadoDe(v: SalidaPanel, corto: boolean): { texto: string; tono: Tono } {
  if (v.estado === 'cancelado') return { texto: 'CANCELADO', tono: 'cancelado' };
  if (v.retraso_min != null && v.retraso_min >= 15) return { texto: corto ? `+${v.retraso_min} MIN` : `RETRASO ${v.retraso_min}'`, tono: 'retraso' };
  return { texto: 'EN HORA', tono: 'ok' };
}

export function horaLocal(utc: string, zona: string | null): string {
  const d = new Date(`${utc.replace(' ', 'T')}Z`);
  return new Intl.DateTimeFormat('es-ES', { timeZone: zona ?? 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}

function celdas(v: SalidaPanel, zona: string | null, corto: boolean): Record<Columna['clave'], string> {
  return {
    hora: horaLocal(v.salida_prevista, zona),
    vuelo: plano(v.vuelo),
    destino: plano(corto ? v.destino_iata : v.destino_ciudad),
    puerta: plano(v.puerta ?? '-'),
    estado: estadoDe(v, corto).texto,
  };
}

const ajusta = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s.padEnd(n, ' '));

export function PanelSalidas() {
  const { data, isError } = useSalidas();
  const reduce = useReducedMotion();
  const movil = useMediaQuery('(max-width: 640px)');
  const cols = movil ? COLUMNAS_MOVIL : COLUMNAS;

  const [pagina, setPagina] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [visible, setVisible] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const rejilla = useRef<HTMLDivElement>(null);

  const vuelos = data?.vuelos ?? [];
  const paginas = Math.max(1, Math.ceil(vuelos.length / FILAS));
  const actuales = vuelos.slice(pagina * FILAS, pagina * FILAS + FILAS);
  const zona = data?.zona ?? null;

  // Texto final de cada fila (para el giro y para la tabla accesible)
  const filas = useMemo(
    () =>
      Array.from({ length: FILAS }, (_, i) => {
        const v = actuales[i];
        if (!v) return { tono: 'vacia' as const, texto: cols.map((c) => ' '.repeat(c.ancho)) };
        const c = celdas(v, zona, movil);
        return { tono: estadoDe(v, movil).tono, texto: cols.map((col) => ajusta(c[col.clave], col.ancho)) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, pagina, movil],
  );

  // Solo avanza y gira si está en pantalla
  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Avance automático de página
  useEffect(() => {
    if (reduce || pausa || !visible || paginas < 2) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setPagina((p) => (p + 1) % paginas);
    }, CADA_MS);
    return () => window.clearInterval(t);
  }, [reduce, pausa, visible, paginas]);

  // Giro de las letras: cada celda pasa por letras al azar antes de quedarse con la suya
  useEffect(() => {
    const r = rejilla.current;
    if (!r) return;
    const spans = Array.from(r.querySelectorAll<HTMLSpanElement>('[data-c]'));
    // mismo orden que los spans: fila → columna → carácter
    const finales = filas.flatMap((f) => f.texto.join('').split(''));
    if (reduce || !visible) {
      spans.forEach((s, i) => (s.textContent = finales[i] ?? ' '));
      return;
    }
    const t0 = performance.now();
    const plan = spans.map((s, i) => {
      const fila = Number(s.dataset.f);
      const col = Number(s.dataset.c);
      const fin = finales[i] ?? ' ';
      const cambia = s.textContent !== fin;
      return { s, fin, cambia, inicio: fila * 60 + col * 12, pasos: cambia ? 4 + ((i * 7) % 5) : 0 };
    });
    let raf = 0;
    const tic = (ahora: number) => {
      const t = ahora - t0;
      let pendiente = false;
      for (const p of plan) {
        if (!p.cambia) continue;
        if (t < p.inicio) {
          pendiente = true;
          continue;
        }
        const paso = Math.floor((t - p.inicio) / PASO_MS);
        if (paso >= p.pasos) {
          if (p.s.textContent !== p.fin) p.s.textContent = p.fin;
          continue;
        }
        pendiente = true;
        const ch = p.fin === ' ' && paso === p.pasos - 1 ? ' ' : ALFABETO[(paso * 13 + p.inicio) % ALFABETO.length];
        if (p.s.textContent !== ch) p.s.textContent = ch;
      }
      if (pendiente) raf = requestAnimationFrame(tic);
    };
    raf = requestAnimationFrame(tic);
    return () => cancelAnimationFrame(raf);
  }, [filas, reduce, visible]);

  const primera = actuales[0];
  const reloj = primera ? horaLocal(primera.salida_prevista, zona) : '--:--';

  return (
    <div className="panel-salidas aparece" style={{ ['--i' as string]: 9 }} ref={raiz}>
      <div className="panel-cab">
        <span className="panel-titulo">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2.5 19h19M3 13.5l3.2 1 4.3-1.4L6 6.8l2-.7 7.2 5.2 4.3-1.4c1.2-.4 2.3.3 2.4 1.2.1.8-.5 1.5-1.4 1.8L6.4 17.6 2 15z" fill="currentColor" />
          </svg>
          {PANEL_SALIDAS.titulo}
        </span>
        <span className="panel-lugar">{PANEL_SALIDAS.lugar}</span>
        <span className="panel-reloj" aria-label={`Hora local en Atlanta: ${reloj}`}>
          {reloj}
        </span>
        <span className="panel-acciones">
          {!reduce && (
            <button type="button" className="panel-boton" onClick={() => setPausa((p) => !p)} aria-pressed={pausa}>
              {pausa ? 'Reanudar' : 'Pausar'}
            </button>
          )}
          <button type="button" className="panel-boton" onClick={() => setPagina((p) => (p + 1) % paginas)} disabled={paginas < 2}>
            Más salidas
          </button>
        </span>
      </div>

      <div className="panel-rejilla" ref={rejilla} aria-hidden="true" style={{ ['--cols' as string]: cols.map((c) => `${c.ancho}fr`).join(' ') }}>
        {cols.map((c) => (
          <span key={c.clave} className="panel-th">
            {c.titulo}
          </span>
        ))}
        {filas.map((f, fi) =>
          cols.map((c, ci) => {
            const desde = cols.slice(0, ci).reduce((n, x) => n + x.ancho, 0); // posición del carácter en la fila
            return (
              <span key={`${fi}-${ci}`} className={`panel-celda tono-${ci === cols.length - 1 ? f.tono : 'base'}`}>
                {Array.from({ length: c.ancho }, (_, k) => (
                  <span key={k} className="flap" data-f={fi} data-c={desde + k}>
                    {' '}
                  </span>
                ))}
              </span>
            );
          }),
        )}
      </div>

      {isError && <p className="panel-aviso">Sin conexión con la base de datos: el panel se llena cuando la API responde.</p>}

      <table className="sr-only">
        <caption>
          {PANEL_SALIDAS.titulo} · {PANEL_SALIDAS.lugar}, página {pagina + 1} de {paginas}
        </caption>
        <thead>
          <tr>
            {COLUMNAS.map((c) => (
              <th key={c.clave} scope="col">
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {actuales.map((v) => (
            <tr key={v.vuelo + v.salida_prevista}>
              <td>{horaLocal(v.salida_prevista, zona)}</td>
              <td>{v.vuelo}</td>
              <td>
                {v.destino_ciudad} ({v.destino_iata})
              </td>
              <td>{v.puerta ?? '—'}</td>
              <td>{estadoDe(v, false).texto.toLowerCase()}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="panel-pie">{esRespaldo(data) ? PANEL_SALIDAS.pie.replace(', en vivo', ' (datos guardados)') : PANEL_SALIDAS.pie}</p>
    </div>
  );
}
