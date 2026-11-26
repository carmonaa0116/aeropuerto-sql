import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useTema } from '../lib/tema';
import { useMediaQuery, useReducedMotion } from '../lib/movimiento';
import { SECCIONES, claveTramo, indiceSeccion } from '../lib/secciones';
import { HTML_AVION } from '../ilustraciones/Jet';
import { entre, rng } from './aleatorio';
import { spritesNube, type TemaNube } from './nubes';
import { medirCalidad } from './calidad';
import { suscribirScroll } from '../lib/scroll';

/**
 * Fondo de la app: un cielo continuo. Se monta UNA vez en el layout.
 * Capas (de atrás hacia delante): degradado → nubes lejanas → fly-bys → nubes medias
 * → [contenido] → nubes de primer plano muy tenues (cielo-frente) → navegación.
 * Cámara (índice de sección) y parallax de ratón se suavizan con lerp en un único rAF.
 */

interface Capa {
  el: HTMLDivElement | null;
  cam: number; // vw que avanza por cada sección
  raton: number; // px de desplazamiento máximo con el puntero
}

const N = SECCIONES.length;
const COLAS = ['#d9481a', '#0d2a4a', '#2f7fd0', '#f0a030'];

function ponerNube(
  capa: HTMLDivElement,
  sprites: string[],
  o: { x: number; y: number; w: number; s: number; volteada: boolean; op: number; sd: number; dl: number },
) {
  const d = document.createElement('div');
  d.className = 'nube' + (o.volteada ? ' volteada' : '');
  d.style.cssText = `left:${o.x}vw;top:${o.y}vh;width:${o.w}vw;opacity:${o.op}`;
  const im = new Image();
  im.src = sprites[o.s % sprites.length];
  im.alt = '';
  im.draggable = false;
  im.decoding = 'async';
  im.style.setProperty('--sd', `${o.sd}s`);
  im.style.setProperty('--dl', `${-o.dl}s`);
  d.append(im);
  capa.append(d);
}

export function Sky() {
  const { pathname } = useLocation();
  const { resuelto } = useTema();
  const reduce = useReducedMotion();
  const movil = useMediaQuery('(max-width: 820px)');
  const punteroFino = useMediaQuery('(pointer: fine)');

  const fondo = useRef<HTMLDivElement>(null);
  const frente = useRef<HTMLDivElement>(null);
  const gradiente = useRef<HTMLDivElement>(null);
  const lejanas = useRef<HTMLDivElement>(null);
  const vuelos = useRef<HTMLDivElement>(null);
  const medias = useRef<HTMLDivElement>(null);
  const primerPlano = useRef<HTMLDivElement>(null);

  // estado del bucle (no provoca renders)
  // k = suavizado de la cámara: lento entre secciones, rápido (casi scrub) en la presentación
  const est = useRef({ camT: 0, cam: 0, tx: 0, ty: 0, mx: 0, my: 0, ratonActivo: false, reduce: false, k: 0.05 });
  const enPresentacion = pathname === '/';
  const tramoPrevio = useRef<string | null>(null);
  const indicePrevio = useRef(0);
  const azar = useRef(rng(77));

  const tema: TemaNube = resuelto === 'dark' ? 'noche' : 'dia';

  // --- nubes: se reconstruyen solo al cambiar de tema o de móvil/escritorio ---
  useEffect(() => {
    const sprites = spritesNube(tema);
    const capas = [lejanas.current, medias.current, primerPlano.current];
    capas.forEach((c) => c?.replaceChildren());
    const R = rng(2026);
    const rr = (a: number, b: number) => entre(R, a, b);
    const factor = movil ? 1.7 : 1; // en móvil, menos nubes
    if (lejanas.current)
      for (let x = -6; x < 330; x += rr(15, 22) * factor)
        ponerNube(lejanas.current, sprites, {
          x, y: rr(2, 52), w: rr(14, 24) * (movil ? 1.8 : 1), s: Math.floor(R() * 6), volteada: R() > 0.5,
          op: rr(0.42, 0.66), sd: rr(18, 30), dl: rr(0, 20),
        });
    if (medias.current)
      for (let x = -8; x < 330; x += rr(30, 40) * factor)
        ponerNube(medias.current, sprites, {
          x, y: rr(62, 92), w: rr(30, 48) * (movil ? 1.6 : 1), s: Math.floor(R() * 6), volteada: R() > 0.5,
          op: rr(0.78, 0.92), sd: rr(16, 26), dl: rr(0, 16),
        });
    // primer plano: muy tenue, solo asoma por el borde inferior; en móvil no hay
    if (primerPlano.current && !movil)
      for (let x = 0; x < 330; x += rr(46, 64))
        ponerNube(primerPlano.current, sprites, {
          x, y: rr(92, 102), w: rr(46, 70), s: Math.floor(R() * 6), volteada: R() > 0.5,
          op: rr(0.22, 0.32), sd: rr(20, 30), dl: rr(0, 16),
        });
    return () => capas.forEach((c) => c?.replaceChildren());
  }, [tema, movil]);

  // --- calidad gráfica adaptativa (cristal con o sin blur) ---
  useEffect(() => medirCalidad(), []);

  // --- bucle único de cámara + ratón; se pausa con la pestaña oculta ---
  useEffect(() => {
    const capas: Capa[] = [
      { el: lejanas.current, cam: 3, raton: 7 },
      { el: vuelos.current, cam: 0, raton: 10 },
      { el: medias.current, cam: 9, raton: 18 },
      { el: primerPlano.current, cam: 20, raton: 52 },
    ];
    const e = est.current;
    let raf = 0;
    let quieto = 0; // frames sin cambios: si se para, no se recalcula
    const frame = () => {
      const k = e.reduce ? 1 : e.k;
      const dCam = (e.camT - e.cam) * k;
      const dx = e.ratonActivo ? (e.tx - e.mx) * 0.06 : -e.mx * 0.06;
      const dy = e.ratonActivo ? (e.ty - e.my) * 0.06 : -e.my * 0.06;
      e.cam += dCam;
      e.mx += dx;
      e.my += dy;
      const moviendo = Math.abs(dCam) > 1e-4 || Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4;
      if (moviendo || quieto < 2) {
        const W = window.innerWidth / 100;
        for (const c of capas)
          if (c.el) c.el.style.transform = `translate3d(${(-e.cam * c.cam * W + e.mx * c.raton).toFixed(2)}px,${(e.my * c.raton * 0.55).toFixed(2)}px,0)`;
      }
      quieto = moviendo ? 0 : quieto + 1;
      raf = requestAnimationFrame(frame);
    };
    const arrancar = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    };
    const visibilidad = () => {
      const oculto = document.hidden;
      [fondo.current, frente.current].forEach((n) => n?.classList.toggle('pausado', oculto));
      vuelos.current?.getAnimations({ subtree: true }).forEach((a) => (oculto ? a.pause() : a.play()));
      if (oculto) cancelAnimationFrame(raf);
      else arrancar();
    };
    const resize = () => {
      quieto = 0;
    };
    arrancar();
    document.addEventListener('visibilitychange', visibilidad);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', visibilidad);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // --- parallax de ratón: solo escritorio con ratón y sin reduced-motion ---
  useEffect(() => {
    const e = est.current;
    e.reduce = reduce;
    e.ratonActivo = !reduce && !movil && punteroFino;
    if (!e.ratonActivo) return;
    const mover = (ev: PointerEvent) => {
      e.tx = (ev.clientX / window.innerWidth) * 2 - 1;
      e.ty = (ev.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', mover, { passive: true });
    return () => window.removeEventListener('pointermove', mover);
  }, [reduce, movil, punteroFino]);

  // --- presentación (/): altitud y cámara siguen al progreso de scroll (0 → 1) ---
  useEffect(() => {
    const g = gradiente.current;
    const e = est.current;
    if (!enPresentacion || reduce) return;
    g?.classList.add('por-scroll');
    e.k = 0.2;
    const baja = suscribirScroll((s) => {
      e.camT = s.p * (N - 1);
      if (g) g.style.transform = `translate3d(0,${(-3.4 * s.vh * s.p).toFixed(1)}px,0)`;
    });
    return () => {
      baja();
      e.k = 0.05;
      g?.classList.remove('por-scroll');
      if (g) g.style.transform = '';
    };
  }, [enPresentacion, reduce]);

  // --- cambio de ruta: altitud del cielo + cámara + fly-by ---
  useEffect(() => {
    const i = indiceSeccion(pathname);
    const idx = i < 0 ? N - 1 : i; // la 404 está "en lo más alto", perdida
    if (pathname !== '/') {
      gradiente.current?.style.setProperty('--altitud', (idx / (N - 1)).toFixed(4));
      est.current.camT = idx;
    } else if (reduce) {
      gradiente.current?.style.setProperty('--altitud', '0');
      est.current.camT = 0;
    }

    const tramo = claveTramo(pathname);
    const anterior = tramoPrevio.current;
    tramoPrevio.current = tramo;
    const dir = idx >= indicePrevio.current ? 1 : -1;
    indicePrevio.current = idx;
    if (anterior === null || anterior === tramo || reduce || document.hidden) return;
    const capa = vuelos.current;
    if (!capa || capa.childElementCount >= 2) return; // como mucho dos a la vez

    const R = azar.current;
    const el = document.createElement('div');
    el.className = 'avion' + (dir < 0 ? ' izquierda' : '');
    const w = entre(R, 7, 13) * (movil ? 1.8 : 1);
    el.style.cssText =
      `width:${w.toFixed(1)}vw;top:${entre(R, 8, 52).toFixed(1)}vh;left:${dir > 0 ? -24 : 112}vw;` +
      `opacity:${entre(R, 0.7, 0.95).toFixed(2)};--tail:${COLAS[Math.floor(R() * COLAS.length)]};--stripe:#0d2a4a;--bd:5s`;
    el.innerHTML = HTML_AVION;
    capa.append(el);
    const a = el.animate(
      [{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${dir > 0 ? 150 : -150}vw,-7vh,0)` }],
      { duration: entre(R, 6500, 9000), easing: 'cubic-bezier(.35,.1,.55,1)' },
    );
    a.onfinish = () => el.remove();
    a.oncancel = () => el.remove();
  }, [pathname, reduce, movil]);

  return (
    <>
      <div className="cielo" ref={fondo} aria-hidden="true">
        <div className="cielo-gradiente" ref={gradiente} />
        <div className="capa ancha" ref={lejanas} />
        <div className="capa" ref={vuelos} />
        <div className="capa ancha" ref={medias} />
      </div>
      <div className="cielo-frente" ref={frente} aria-hidden="true">
        <div className="capa ancha" ref={primerPlano} />
      </div>
    </>
  );
}
