import { useEffect, useMemo, useRef } from 'react';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import estadosTopo from 'us-atlas/states-albers-10m.json';
import type { Fila, RespuestaEscalas, RespuestaMapa } from '../../api/tipos';
import type { VistaMapa } from './contenido';
import { useTema } from '../../lib/tema';

/**
 * Mapa de rutas de 06 · Las consultas.
 * - Fondo: estados de EE. UU. (us-atlas, ya proyectados en Albers 975×610) en SVG.
 * - Arcos: las rutas con vuelos (GET /api/presentacion/mapa), A→B y B→A juntas, en un <canvas>.
 *   Al entrar en pantalla se dibujan de las más voladas a las menos; después, unos aviones
 *   recorren las rutas con más vuelos. La red ya dibujada se guarda en un lienzo aparte
 *   y cada fotograma solo copia esa imagen y mueve los aviones.
 * - Capas de consulta: Q02 (cuartiles), Q05 (rachas) y Q06 (escalas desde ATL) en SVG/canvas.
 * - Solo se anima mientras se ve; con reduced-motion se pinta el estado final y no hay aviones.
 */

const ANCHO = 975;
const ALTO = 610;
// La proyección con la que están hechos los archivos *-albers-10m de us-atlas
const proyeccion = geoAlbersUsa().scale(1300).translate([487.5, 305]);

type Punto = [number, number];

interface Aeropuerto {
  iata: string;
  ciudad: string;
  p: Punto;
  salidas: number;
}

interface Arco {
  a: Punto;
  c: Punto; // punto de control (curva cuadrática)
  b: Punto;
  vuelos: number;
  peso: number; // 0..1 (raíz de vuelos / máximo)
  retardo: number; // 0..0.6 del progreso de entrada
}

const CUARTIL_COLOR = ['#d9481a', '#e09a00', '#4f95dc', '#1d5fa8'];

/** Curva que se arquea hacia el norte (arriba), proporcional a la distancia. */
function arco(a: Punto, b: Punto): Punto {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 1;
  let nx = -dy / d;
  let ny = dx / d;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const k = Math.min(0.22 * d, 90);
  return [mx + nx * k, my + ny * k];
}

const lerp = (p: Punto, q: Punto, t: number): Punto => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const bezier = (a: Punto, c: Punto, b: Punto, t: number): Punto => lerp(lerp(a, c, t), lerp(c, b, t), t);

/** Dibuja el tramo 0..t de la curva (de Casteljau). */
function trazar(ctx: CanvasRenderingContext2D, a: Punto, c: Punto, b: Punto, t: number) {
  ctx.moveTo(a[0], a[1]);
  if (t >= 1) {
    ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]);
    return;
  }
  const c1 = lerp(a, c, t);
  const fin = bezier(a, c, b, t);
  ctx.quadraticCurveTo(c1[0], c1[1], fin[0], fin[1]);
}

interface Etiqueta {
  clave: string;
  texto: string;
  p: Punto;
  r: number; // radio del símbolo (para separar la etiqueta)
  clase?: string;
}

interface Colocada extends Etiqueta {
  x: number;
  y: number;
  ancla: 'start' | 'end' | 'middle';
}

/**
 * Coloca etiquetas sin que se pisen: prueba a la derecha, a la izquierda, arriba y abajo del
 * punto, en orden de prioridad; si no cabe en ninguna posición, la etiqueta no se pinta.
 */
function colocar(lista: Etiqueta[], tam: number): Colocada[] {
  const cajas: [number, number, number, number][] = [];
  const fuera = (x0: number, y0: number, x1: number, y1: number) => x0 < 2 || y0 < 2 || x1 > ANCHO - 2 || y1 > ALTO - 2;
  const choca = (x0: number, y0: number, x1: number, y1: number) => cajas.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b);
  const res: Colocada[] = [];
  for (const e of lista) {
    const w = e.texto.length * tam * 0.6;
    const h = tam;
    const sep = e.r + 3;
    const opciones: [number, number, Colocada['ancla'], number, number, number, number][] = [
      [e.p[0] + sep, e.p[1] + h * 0.35, 'start', e.p[0] + sep, e.p[1] - h / 2, e.p[0] + sep + w, e.p[1] + h / 2],
      [e.p[0] - sep, e.p[1] + h * 0.35, 'end', e.p[0] - sep - w, e.p[1] - h / 2, e.p[0] - sep, e.p[1] + h / 2],
      [e.p[0], e.p[1] - sep - 2, 'middle', e.p[0] - w / 2, e.p[1] - sep - h - 2, e.p[0] + w / 2, e.p[1] - sep],
      [e.p[0], e.p[1] + sep + h, 'middle', e.p[0] - w / 2, e.p[1] + sep, e.p[0] + w / 2, e.p[1] + sep + h + 2],
    ];
    const ok = opciones.find(([, , , x0, y0, x1, y1]) => !fuera(x0, y0, x1, y1) && !choca(x0, y0, x1, y1));
    if (!ok) continue;
    cajas.push([ok[3], ok[4], ok[5], ok[6]]);
    res.push({ ...e, x: ok[0], y: ok[1], ancla: ok[2] });
  }
  return res;
}

const suave = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

interface Colores {
  arco: string;
  arcoQ06a: string;
  arcoQ06b: string;
  avion: string;
  oscuro: boolean;
}

function leerColores(el: HTMLElement): Colores {
  const cs = getComputedStyle(el);
  const v = (n: string, def: string) => cs.getPropertyValue(n).trim() || def;
  return {
    arco: v('--mapa-arco', '#2f7fd0'),
    arcoQ06a: v('--mapa-q06-a', '#1d6fc2'),
    arcoQ06b: v('--mapa-q06-b', '#d9481a'),
    avion: v('--mapa-avion', '#ffffff'),
    oscuro: document.documentElement.dataset.theme === 'dark',
  };
}

export interface CapaQ06 {
  origen: Punto;
  tramos: { a: Punto; c: Punto; b: Punto; segundo: boolean; retardo: number }[];
}

export function MapaRutas({
  datos,
  vista,
  q02,
  q05,
  escalas,
  reduce,
  etiqueta,
  movil,
}: {
  datos: RespuestaMapa | undefined;
  vista: VistaMapa['id'];
  q02: Fila[] | undefined;
  q05: Fila[] | undefined;
  escalas: RespuestaEscalas | undefined;
  reduce: boolean;
  etiqueta: string;
  movil: boolean;
}) {
  const { resuelto } = useTema();
  const caja = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const revelada = useRef(false); // la red ya se dibujó una vez: al cambiar de vista no se repite

  // Fondo: estados y contorno del país (una sola vez)
  const fondo = useMemo(() => {
    const topo = estadosTopo as unknown as Topology<{ states: GeometryCollection; nation: GeometryCollection }>;
    const camino = geoPath();
    const estados = camino(mesh(topo, topo.objects.states, (a, b) => a !== b)) ?? '';
    const pais = camino(feature(topo, topo.objects.nation)) ?? '';
    return { estados, pais };
  }, []);

  // Aeropuertos y arcos proyectados
  const red = useMemo(() => {
    const porIata = new Map<string, Aeropuerto>();
    if (!datos) return { porIata, arcos: [] as Arco[], aeropuertos: [] as Aeropuerto[], maxSalidas: 1, dibujadas: 0 };
    for (const [iata, ciudad, lat, lon, salidas] of datos.aeropuertos) {
      const p = proyeccion([lon, lat]);
      if (p) porIata.set(iata, { iata, ciudad, p: [p[0], p[1]], salidas });
    }
    // A→B y B→A en un solo arco
    const juntas = new Map<string, { a: string; b: string; vuelos: number }>();
    for (const [o, d, n] of datos.rutas) {
      const [x, y] = o < d ? [o, d] : [d, o];
      const k = `${x}-${y}`;
      const r = juntas.get(k);
      if (r) r.vuelos += n;
      else juntas.set(k, { a: x, b: y, vuelos: n });
    }
    const lista = [...juntas.values()].filter((r) => porIata.has(r.a) && porIata.has(r.b));
    const max = Math.max(1, ...lista.map((r) => r.vuelos));
    lista.sort((r, s) => s.vuelos - r.vuelos);
    const arcos: Arco[] = lista.map((r, i) => {
      const a = porIata.get(r.a)!.p;
      const b = porIata.get(r.b)!.p;
      return { a, b, c: arco(a, b), vuelos: r.vuelos, peso: Math.sqrt(r.vuelos / max), retardo: (i / lista.length) * 0.6 };
    });
    const aeropuertos = [...porIata.values()].sort((x, y) => y.salidas - x.salidas);
    const dirigidas = datos.rutas.filter(([o, d]) => porIata.has(o) && porIata.has(d)).length;
    return { porIata, arcos, aeropuertos, maxSalidas: aeropuertos[0]?.salidas ?? 1, dibujadas: dirigidas };
  }, [datos]);

  // Q06: ATL → escala → destino
  const capaQ06 = useMemo<CapaQ06 | null>(() => {
    if (!escalas) return null;
    const o = red.porIata.get(escalas.origen);
    if (!o) return null;
    const tramos: CapaQ06['tramos'] = [];
    escalas.itinerarios.forEach((it, i) => {
      const d = red.porIata.get(it.destino);
      const e = it.escala ? red.porIata.get(it.escala) : undefined;
      const retardo = (i / Math.max(1, escalas.itinerarios.length)) * 0.5;
      if (d && e) {
        tramos.push({ a: o.p, b: e.p, c: arco(o.p, e.p), segundo: false, retardo });
        tramos.push({ a: e.p, b: d.p, c: arco(e.p, d.p), segundo: true, retardo: retardo + 0.25 });
      } else if (d) {
        tramos.push({ a: o.p, b: d.p, c: arco(o.p, d.p), segundo: false, retardo });
      }
    });
    return { origen: o.p, tramos };
  }, [escalas, red]);

  // Dibujo en el canvas
  useEffect(() => {
    const cv = lienzo.current;
    const cj = caja.current;
    if (!cv || !cj || red.arcos.length === 0) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const colores = leerColores(cj);
    const ligera = document.documentElement.dataset.calidad === 'ligera';
    const atenuar = vista === 'red' ? 1 : vista === 'q06' ? 0.28 : 0.4;

    let escala = 1;
    let base: HTMLCanvasElement | null = null; // la red ya dibujada (cuando acaba la entrada)
    const dimensionar = () => {
      const r = cj.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      escala = (r.width / ANCHO) * dpr;
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round((r.width * ALTO) / ANCHO * dpr);
      base = null;
    };
    dimensionar();

    const pintarRed = (c: CanvasRenderingContext2D, g: number) => {
      c.setTransform(escala, 0, 0, escala, 0, 0);
      c.lineCap = 'round';
      c.strokeStyle = colores.arco;
      c.globalCompositeOperation = colores.oscuro ? 'lighter' : 'source-over';
      // de menos a más voladas, para que las gruesas queden encima
      for (let i = red.arcos.length - 1; i >= 0; i--) {
        const x = red.arcos[i];
        const t = suave((g - x.retardo) / 0.4);
        if (t <= 0) continue;
        c.globalAlpha = (0.05 + 0.55 * x.peso) * atenuar;
        c.lineWidth = 0.35 + 2.4 * x.peso;
        c.beginPath();
        trazar(c, x.a, x.c, x.b, t);
        c.stroke();
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    };

    const pintarQ06 = (c: CanvasRenderingContext2D, g: number) => {
      if (vista !== 'q06' || !capaQ06) return;
      c.setTransform(escala, 0, 0, escala, 0, 0);
      c.lineCap = 'round';
      for (const tr of capaQ06.tramos) {
        const t = suave((g - tr.retardo) / 0.45);
        if (t <= 0) continue;
        c.strokeStyle = tr.segundo ? colores.arcoQ06b : colores.arcoQ06a;
        c.globalAlpha = 0.85;
        c.lineWidth = tr.segundo ? 1.6 : 2.2;
        c.beginPath();
        trazar(c, tr.a, tr.c, tr.b, t);
        c.stroke();
      }
      c.globalAlpha = 1;
    };

    // Aviones: recorren las rutas con más vuelos (o los itinerarios de Q06)
    const caminos =
      vista === 'q06' && capaQ06
        ? capaQ06.tramos.map((t, i) => ({ ...t, dur: 3.2 + (i % 5) * 0.4, fase: (i * 0.137) % 1, ida: true }))
        : red.arcos.slice(0, ligera ? 14 : 36).map((x, i) => ({
            a: x.a,
            b: x.b,
            c: x.c,
            dur: 3 + Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) / 110,
            fase: (i * 0.618) % 1,
            ida: i % 2 === 0,
          }));

    const pintarAviones = (c: CanvasRenderingContext2D, seg: number) => {
      c.setTransform(escala, 0, 0, escala, 0, 0);
      for (const k of caminos) {
        let u = (seg / k.dur + k.fase) % 1;
        if (!k.ida) u = 1 - u;
        const p = bezier(k.a, k.c, k.b, u);
        const cola = bezier(k.a, k.c, k.b, Math.max(0, Math.min(1, k.ida ? u - 0.06 : u + 0.06)));
        const fade = Math.sin(Math.PI * u); // aparece y desaparece en los extremos
        const g = c.createLinearGradient(cola[0], cola[1], p[0], p[1]);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, colores.avion);
        c.globalAlpha = 0.9 * fade;
        c.strokeStyle = g;
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(cola[0], cola[1]);
        c.lineTo(p[0], p[1]);
        c.stroke();
        c.fillStyle = colores.avion;
        c.beginPath();
        c.arc(p[0], p[1], 1.9, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    };

    const DUR_ENTRADA = 2600;
    let t0 = 0; // cuándo empezó la entrada (0 = aún no se ha visto)
    let raf = 0;
    let visible = false;

    const fotograma = (ahora: number) => {
      raf = 0;
      if (!t0 && visible) t0 = ahora; // la entrada empieza cuando el mapa se ve, no al montar
      const g = reduce ? 1.6 : t0 ? (ahora - t0) / DUR_ENTRADA : 0; // > 1: entrada terminada (Q06 dura algo más)
      const gRed = revelada.current ? 2 : g;
      if (g >= 1.6) revelada.current = true;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (g >= 1.6) {
        if (!base) {
          base = document.createElement('canvas');
          base.width = cv.width;
          base.height = cv.height;
          const b = base.getContext('2d')!;
          pintarRed(b, 2);
          pintarQ06(b, 2);
        }
        ctx.drawImage(base, 0, 0);
      } else {
        pintarRed(ctx, gRed);
        pintarQ06(ctx, g);
      }
      if (!reduce && t0) pintarAviones(ctx, (ahora - t0) / 1000);
      if (visible && !reduce) raf = requestAnimationFrame(fotograma);
    };

    const pedir = () => {
      if (!raf) raf = requestAnimationFrame(fotograma);
    };

    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) pedir();
      },
      { threshold: 0.15 },
    );
    io.observe(cj);
    const ro = new ResizeObserver(() => {
      dimensionar();
      pedir();
    });
    ro.observe(cj);
    pedir();

    return () => {
      io.disconnect();
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [red, capaQ06, vista, reduce, resuelto]);

  // Capas en SVG (puntos, etiquetas, cuartiles, rachas)
  const radio = (s: number) => 1.2 + 6 * Math.sqrt(s / red.maxSalidas);
  const radioQ02 = (s: number) => 4 + 7 * Math.sqrt(s / red.maxSalidas);
  // En el móvil el mapa mide ~350 px: letra más grande (en unidades del mapa) y menos etiquetas
  const tam = movil ? 26 : 12;

  const etiquetas = useMemo(() => {
    const L: Etiqueta[] = [];
    if (vista === 'red') {
      for (const a of red.aeropuertos.slice(0, movil ? 6 : 12)) L.push({ clave: a.iata, texto: a.iata, p: a.p, r: radio(a.salidas) });
    } else if (vista === 'q02') {
      for (const f of q02 ?? []) {
        const a = red.porIata.get(String(f.codigo_iata));
        if (a && Number(f.cuartil) === 1)
          L.push({ clave: a.iata, texto: movil ? a.iata : `${a.iata} · ${String(f.retraso_medio_min).replace('.', ',')} min`, p: a.p, r: radioQ02(a.salidas), clase: 'fuerte' });
      }
    } else if (vista === 'q05') {
      (q05 ?? []).forEach((f) => {
        const a = red.porIata.get(String(f.codigo_iata));
        const dias = Number(f.dias_seguidos);
        if (a) L.push({ clave: `${a.iata}-${String(f.inicio)}`, texto: `${a.iata} · ${dias} días`, p: a.p, r: 5 + dias * 2.6, clase: 'fuerte' });
      });
    } else if (vista === 'q06' && escalas && capaQ06) {
      L.push({ clave: 'origen', texto: escalas.origen, p: capaQ06.origen, r: 8, clase: 'fuerte' });
      if (!movil)
        for (const it of escalas.itinerarios) {
          const a = red.porIata.get(it.destino);
          if (a) L.push({ clave: `d-${it.destino}`, texto: it.destino, p: a.p, r: 3, clase: 'peque' });
        }
    }
    return colocar(L, tam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, red, q02, q05, escalas, capaQ06, movil, tam]);

  return (
    <div className={`mapa vista-${vista}${reduce ? ' quieto' : ''}`} ref={caja} role="img" aria-label={etiqueta}>
      <svg className="mapa-fondo" viewBox={`0 0 ${ANCHO} ${ALTO}`} aria-hidden="true">
        <path className="mapa-pais" d={fondo.pais} />
        <path className="mapa-estados" d={fondo.estados} />
      </svg>
      <canvas ref={lienzo} className="mapa-lienzo" aria-hidden="true" />
      <svg className="mapa-capas" viewBox={`0 0 ${ANCHO} ${ALTO}`} aria-hidden="true">
        {/* todos los aeropuertos con vuelos */}
        <g className="mapa-puntos">
          {red.aeropuertos.map((a) => (
            <circle key={a.iata} cx={a.p[0]} cy={a.p[1]} r={radio(a.salidas)} />
          ))}
        </g>

        {vista === 'q02' &&
          (q02 ?? []).map((f) => {
            const a = red.porIata.get(String(f.codigo_iata));
            if (!a) return null;
            const cuartil = Number(f.cuartil);
            return (
              <g key={a.iata} className={`mapa-q02 c${cuartil}`}>
                <circle cx={a.p[0]} cy={a.p[1]} r={radioQ02(a.salidas)} fill={CUARTIL_COLOR[cuartil - 1]} />
              </g>
            );
          })}

        {vista === 'q05' &&
          (q05 ?? []).map((f, i) => {
            const a = red.porIata.get(String(f.codigo_iata));
            if (!a) return null;
            const dias = Number(f.dias_seguidos);
            return (
              <g key={`${a.iata}-${i}`} className="mapa-q05" style={{ ['--d' as string]: `${i * 0.18}s` }}>
                <circle className="anillo" cx={a.p[0]} cy={a.p[1]} r={5 + dias * 2.6} />
                <circle className="nucleo" cx={a.p[0]} cy={a.p[1]} r={3.2} />
              </g>
            );
          })}

        {vista === 'q06' && escalas && (
          <g className="mapa-q06">
            {[...new Set(escalas.itinerarios.map((it) => it.escala).filter(Boolean) as string[])].map((iata) => {
              const a = red.porIata.get(iata);
              return a ? <circle key={`e-${iata}`} className="escala" cx={a.p[0]} cy={a.p[1]} r={4.2} /> : null;
            })}
            {escalas.itinerarios.map((it) => {
              const a = red.porIata.get(it.destino);
              return a ? <circle key={`d-${it.destino}`} className="destino" cx={a.p[0]} cy={a.p[1]} r={3} /> : null;
            })}
            {capaQ06 && <circle className="origen" cx={capaQ06.origen[0]} cy={capaQ06.origen[1]} r={7} />}
          </g>
        )}

        <g className="mapa-etiquetas" key={vista}>
          {etiquetas.map((e) => (
            <text
              key={e.clave}
              className={`mapa-etiqueta${e.clase ? ` ${e.clase}` : ''}`}
              x={e.x}
              y={e.y}
              textAnchor={e.ancla}
              style={{ fontSize: e.clase === 'peque' ? tam * 0.8 : tam }}
            >
              {e.texto}
            </text>
          ))}
        </g>
      </svg>
    </div>
  );
}

/** Número de rutas dibujadas (sentido incluido) y aeropuertos, para el texto de la escena. */
export function resumenRed(datos: RespuestaMapa | undefined) {
  if (!datos) return null;
  return { rutas: datos.rutas.length, aeropuertos: datos.aeropuertos.length, ms: datos.ms };
}
