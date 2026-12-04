import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { esRespaldo, getJson } from '../../api/cliente';
import type { RespuestaCifras } from '../../api/tipos';
import { spritesNube } from '../../cielo/nubes';
import { Jet } from '../../ilustraciones/Jet';
import { BotonDescarga } from './BotonDescarga';
import { useTema } from '../../lib/tema';
import { useMediaQuery, useReducedMotion } from '../../lib/movimiento';
import { easeAcelera, easeTelon, suscribirScroll, tramo, type EstadoScroll } from '../../lib/scroll';

/**
 * E1 · HERO. Capas: nubes traseras → aviones → nubes delanteras → título.
 * - Al cargar: las nubes se juntan (por tiempo).
 * - Aviones: cruzan la pantalla en bucle, el rojo de izquierda a derecha y el azul al revés,
 *   a distinta velocidad (el lejano más despacio). Con reduced-motion se quedan quietos.
 * - Al hacer scroll (scrub, reversible): las nubes se retiran como un telón y los aviones
 *   aceleran en su sentido subiendo e inclinándose. Misma lógica que cover() y planesExit()
 *   de la presentación, pero ligada al progreso.
 * La sección mide 175vh y su interior es sticky: el telón ocupa los primeros 75vh de scroll, así la
 * escena siguiente ya asoma mientras se retiran las nubes (no queda una pantalla de cielo vacío).
 */

interface NubePortada {
  x: number; // vw
  y: number; // vh
  w: number; // vw
  s: number; // variante de sprite
  volteada?: boolean;
  op?: number;
}

// Posiciones de la presentación (portada): nubes traseras y delanteras
const ATRAS: NubePortada[] = [
  { x: -12, y: 46, w: 50, s: 0 },
  { x: 60, y: 26, w: 42, s: 2, volteada: true },
  { x: 34, y: 62, w: 46, s: 4 },
  { x: 76, y: 58, w: 40, s: 1, volteada: true },
  { x: -2, y: 4, w: 32, s: 3 },
  { x: 64, y: 0, w: 30, s: 5, volteada: true },
  { x: 30, y: 30, w: 34, s: 1, op: 0.8 },
];
const DELANTE: NubePortada[] = [
  { x: -8, y: 66, w: 56, s: 2 },
  { x: 48, y: 74, w: 60, s: 5, volteada: true },
  { x: 82, y: 42, w: 32, s: 3 },
  { x: 16, y: 30, w: 26, s: 0, volteada: true, op: 0.92 },
  { x: 36, y: 88, w: 50, s: 1 },
  { x: -6, y: 36, w: 22, s: 4, op: 0.9 },
];

/** Hacia dónde y cuánto se retira cada nube (como cover() de la presentación). */
function retirada(c: NubePortada, i: number) {
  const centro = c.x + c.w / 2;
  const off = centro - 50;
  const central = Math.abs(off) < 10;
  return {
    dir: central ? (i % 2 ? 1 : -1) : Math.sign(off),
    dist: 70 + Math.abs(off) * 1.1 + c.w * 0.6, // vw
    dy: central ? (c.y > 50 ? 28 : -22) : c.y > 50 ? 6 : -4, // vh
    retardo: (i % 4) * 0.06, // en unidades de progreso
  };
}

/**
 * Aviones que cruzan la portada en bucle.
 * left/top/w: posición en reposo (vw/vh), la que se ve con reduced-motion.
 * dir: 1 = de izquierda a derecha, -1 = de derecha a izquierda (avión volteado, clase .izquierda).
 * dur: segundos que tarda en cruzar; el lejano (más pequeño) va más despacio → profundidad.
 * fase: punto del recorrido (0..1) en el que empieza al cargar la página; si es negativa,
 *   el avión espera fuera de pantalla (−0,08 con dur 32 ≈ 2,5 s) antes de su primer cruce.
 */
interface AvionPortada {
  left: number;
  top: number;
  w: number;
  tail: string;
  stripe: string;
  op: number;
  bd: string;
  dir: 1 | -1;
  dur: number;
  fase: number;
}

const AVIONES: AvionPortada[] = [
  { left: 3, top: 12, w: 36, tail: '#d9481a', stripe: '#0d2a4a', op: 1, bd: '7.5s', dir: 1, dur: 22, fase: 0.04 },
  { left: 57, top: 47, w: 25, tail: '#0d2a4a', stripe: '#2f7fd0', op: 0.8, bd: '6s', dir: -1, dur: 32, fase: -0.08 },
];
const AVION_MOVIL: AvionPortada = { left: 6, top: 14, w: 64, tail: '#d9481a', stripe: '#0d2a4a', op: 1, bd: '7s', dir: 1, dur: 14, fase: 0.08 };

/**
 * Posición horizontal (vw, borde izquierdo del avión) en el punto u (0..1) del cruce.
 * Empieza y acaba fuera de pantalla con la estela incluida (la estela mide 0,8 × el ancho
 * y va por detrás del avión).
 */
function cruce(a: AvionPortada, u: number) {
  const desde = a.dir === 1 ? -a.w - 2 : 102;
  const hasta = a.dir === 1 ? 100 + a.w * 0.8 + 2 : -a.w * 1.8 - 2;
  return desde + (hasta - desde) * u;
}

const TITULO = 'Aeropuerto';
const DUR_NUBES = 2600; // ms de la entrada al cargar
const RECORRIDO = 0.75; // pantallas de scroll que dura el telón (= alto del hero - 100vh)

export function Hero() {
  const { resuelto } = useTema();
  const reduce = useReducedMotion();
  const movil = useMediaQuery('(max-width: 820px)');
  const sprites = spritesNube(resuelto === 'dark' ? 'noche' : 'dia');

  const cifras = useQuery({
    queryKey: ['cifras'],
    queryFn: ({ signal }) => getJson<RespuestaCifras>('/api/proyecto/cifras', signal),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const vuelos = cifras.data?.tablas.find((t) => t.tabla === 'vuelo')?.filas;

  // En móvil: menos nubes pero más grandes (en vw serían diminutas en 390 px)
  const atras = useMemo(() => (movil ? ATRAS.slice(0, 5).map((c) => ({ ...c, x: c.x * 0.8 - 20, w: c.w * 1.9 })) : ATRAS), [movil]);
  const delante = useMemo(() => (movil ? DELANTE.slice(0, 4).map((c) => ({ ...c, x: c.x * 0.8 - 22, w: c.w * 1.8 })) : DELANTE), [movil]);
  const aviones = movil ? [AVION_MOVIL] : AVIONES;

  const refNubes = useRef<(HTMLDivElement | null)[]>([]);
  const refAviones = useRef<(HTMLDivElement | null)[]>([]);
  const refCapas = useRef<(HTMLDivElement | null)[]>([]);
  const refTexto = useRef<HTMLDivElement>(null);
  const refPista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nubes = [...atras.map(retirada), ...delante.map(retirada)].map((r, i) => ({ el: refNubes.current[i], r }));
    const planos = refAviones.current;
    const texto = refTexto.current;
    const pista = refPista.current;

    if (reduce) {
      // sin scrub ni entrada: todo en su sitio y visible
      [...nubes.map((n) => n.el), ...planos, texto, pista, ...refCapas.current].forEach((el) => {
        if (el) {
          el.style.transform = '';
          el.style.opacity = '';
          el.style.visibility = '';
        }
      });
      return;
    }

    let h = 0; // progreso del hero por scroll (0..1)
    let vh = window.innerHeight;
    const t0 = performance.now();
    let raf = 0;
    let hnPintado = -1; // último progreso con el que se pintaron nubes y texto
    let hPintado = -1;

    const pintar = (ahora: number) => {
      const tn = Math.min(1, (ahora - t0) / DUR_NUBES);
      const entrada = 1 - easeTelon(tn); // 1 → 0: las nubes se juntan al cargar
      const hn = Math.max(h, entrada);
      // con el telón ya fuera, las capas del hero no se componen (ahorra fotogramas)
      const oculto = h >= 0.999;
      const vis = oculto ? 'hidden' : '';
      refCapas.current.forEach((c) => {
        if (c && c.style.visibility !== vis) c.style.visibility = vis;
      });
      // nubes y texto solo cambian con la entrada o el scroll: no se repintan en cada fotograma
      if (hn !== hnPintado) {
        hnPintado = hn;
        for (const { el, r } of nubes) {
          if (!el) continue;
          const e = easeTelon(tramo(hn, r.retardo, r.retardo + 0.7));
          const fuera = tramo(e, 0.25, 0.95);
          el.style.transform = `translate3d(${(r.dir * r.dist * e).toFixed(2)}vw,${(r.dy * e).toFixed(2)}vh,0) scale(${(1 + 0.18 * e).toFixed(3)})`;
          el.style.opacity = (1 - fuera).toFixed(3);
        }
      }
      if (h !== hPintado) {
        hPintado = h;
        if (texto) {
          const f = tramo(h, 0.3, 0.75);
          texto.style.opacity = (1 - f).toFixed(3);
          // casi invisible: que el botón de descarga no se pueda pulsar sin verlo
          texto.style.pointerEvents = f > 0.9 ? 'none' : '';
          texto.style.transform = `translate3d(0,${(-0.08 * vh * tramo(h, 0, 1)).toFixed(1)}px,0) scale(${(1 - 0.04 * f).toFixed(3)})`;
        }
        if (pista) pista.style.opacity = (1 - tramo(h, 0, 0.06)).toFixed(3);
      }
      // aviones: cruzan en bucle por tiempo; con el scroll aceleran en su sentido y suben
      const t = (ahora - t0) / 1000;
      planos.forEach((el, i) => {
        const a = aviones[i];
        if (!el || !a) return;
        const v = t / a.dur + a.fase;
        const u = v < 0 ? 0 : v % 1; // 0 = fuera de pantalla, a punto de entrar
        const sal = easeAcelera(tramo(h, i * 0.05, 0.8 + i * 0.1)); // 0 → 1 con el scroll
        const x = cruce(a, u) - a.left + a.dir * 150 * sal;
        const y = -10 * sal;
        const rot = -5 * sal * a.dir; // morro arriba en los dos sentidos
        el.style.transform = `translate3d(${x.toFixed(2)}vw,${y.toFixed(2)}vh,0) rotate(${rot.toFixed(2)}deg)`;
      });
      // bucle continuo mientras el hero se ve; con el telón fuera se para y el scroll lo despierta
      raf = oculto ? 0 : requestAnimationFrame(pintar);
    };

    const baja = suscribirScroll((s: EstadoScroll) => {
      vh = s.vh;
      h = tramo(s.y, 0, s.vh * RECORRIDO);
      if (!raf) pintar(performance.now());
    });
    raf = requestAnimationFrame(pintar);
    return () => {
      baja();
      cancelAnimationFrame(raf);
    };
  }, [reduce, atras, delante, aviones]);

  const nube = (c: NubePortada, i: number) => (
    <div
      key={i}
      className={'nube hero-nube' + (c.volteada ? ' volteada' : '')}
      style={{ left: `${c.x}vw`, top: `${c.y}vh`, width: `${c.w}vw`, opacity: c.op ?? 1 }}
    >
      <div
        className="ci"
        ref={(el) => {
          refNubes.current[i] = el;
        }}
      >
        <img src={sprites[c.s % sprites.length]} alt="" draggable={false} style={{ ['--sd' as string]: `${14 + (i % 5) * 2}s`, ['--dl' as string]: `${-i * 1.7}s` }} />
      </div>
    </div>
  );

  return (
    <section className="escena hero" id="inicio" aria-labelledby="hero-titulo">
      <div className="hero-fijo">
        <div className="hero-capa" aria-hidden="true" ref={(el) => { refCapas.current[0] = el; }}>
          {atras.map((c, i) => nube(c, i))}
        </div>
        <div className="hero-capa" aria-hidden="true" ref={(el) => { refCapas.current[1] = el; }}>
          {aviones.map((a, i) => (
            <div
              key={i}
              className={'avion hero-avion' + (a.dir === -1 ? ' izquierda' : '')}
              ref={(el) => {
                refAviones.current[i] = el;
              }}
              style={{
                left: `${a.left}vw`,
                top: `${a.top}vh`,
                width: `${a.w}vw`,
                opacity: a.op,
                ['--tail' as string]: a.tail,
                ['--stripe' as string]: a.stripe,
                ['--bd' as string]: a.bd,
              }}
            >
              <div className="avion-cuerpo">
                <div className="estela" />
                <div className="estela e2" />
                <Jet />
              </div>
            </div>
          ))}
        </div>
        <div className="hero-capa" aria-hidden="true" ref={(el) => { refCapas.current[2] = el; }}>
          {delante.map((c, i) => nube(c, atras.length + i))}
        </div>

        <div className="hero-texto" ref={refTexto}>
          <div className="hero-pre">Proyecto</div>
          <h1 id="hero-titulo" className="hero-h1" aria-label={TITULO}>
            {[...TITULO].map((l, k) => (
              <span key={k} className="hero-letra" aria-hidden="true" style={{ ['--k' as string]: k }}>
                {l}
              </span>
            ))}
          </h1>
          <p className="hero-sub">
            Una base de datos MySQL con{' '}
            {vuelos != null ? (
              <strong title={esRespaldo(cifras.data) ? 'COUNT(*) de vuelo (dato guardado)' : 'COUNT(*) de vuelo, en vivo'}>{vuelos.toLocaleString('es-ES')}</strong>
            ) : (
              <span className="hero-cifra-cargando" aria-label="contando vuelos">
                ·····
              </span>
            )}{' '}
            vuelos reales
          </p>
          <ul className="hero-chips" aria-label="Datos del proyecto">
            <li className="chip">SQL avanzado</li>
            <li className="chip">Alejandro Carmona</li>
            <li className="chip">Ironhack · 2026</li>
          </ul>
          <p className="hero-descarga">
            <BotonDescarga />
          </p>
        </div>

        <div className="hero-pista" ref={refPista} aria-hidden="true">
          <span>Desliza para despegar</span>
          <svg viewBox="0 0 16 24">
            <path d="M8 3v16M2 13l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </section>
  );
}
