/**
 * Motor de scroll de la presentación: UN listener `scroll` pasivo y UN requestAnimationFrame
 * para todos los que necesitan el progreso (cielo, hero, escenas con scrub).
 * - En el bucle no se lee layout: la altura del documento y del viewport se cachean con
 *   ResizeObserver / resize; scrollY se lee en el evento.
 * - Solo se notifica cuando algo ha cambiado (scroll o tamaño).
 */
export interface EstadoScroll {
  y: number; // scrollY
  vh: number; // alto del viewport
  max: number; // scroll máximo (alto del documento - vh)
  p: number; // progreso 0..1 de toda la página
}

type Oyente = (s: EstadoScroll) => void;

const oyentes = new Set<Oyente>();
const estado: EstadoScroll = { y: 0, vh: 1, max: 1, p: 0 };
let raf = 0;
let pendiente = false;
let ro: ResizeObserver | null = null;

function medir() {
  estado.vh = window.innerHeight || 1;
  estado.max = Math.max(1, document.documentElement.scrollHeight - estado.vh);
}

function programar() {
  if (pendiente) return;
  pendiente = true;
  raf = requestAnimationFrame(() => {
    pendiente = false;
    estado.p = Math.min(1, Math.max(0, estado.y / estado.max));
    oyentes.forEach((f) => f(estado));
  });
}

function alScroll() {
  estado.y = window.scrollY;
  programar();
}

function alCambiarTamano() {
  medir();
  estado.y = window.scrollY;
  programar();
}

function arrancar() {
  medir();
  estado.y = window.scrollY;
  window.addEventListener('scroll', alScroll, { passive: true });
  window.addEventListener('resize', alCambiarTamano, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(alCambiarTamano);
    ro.observe(document.body);
  }
}

function parar() {
  window.removeEventListener('scroll', alScroll);
  window.removeEventListener('resize', alCambiarTamano);
  ro?.disconnect();
  ro = null;
  cancelAnimationFrame(raf);
  pendiente = false;
}

/** Se suscribe al progreso de scroll; recibe el estado inmediatamente. Devuelve la baja. */
export function suscribirScroll(f: Oyente): () => void {
  if (oyentes.size === 0) arrancar();
  oyentes.add(f);
  programar();
  return () => {
    oyentes.delete(f);
    if (oyentes.size === 0) parar();
  };
}

/** Valor 0..1 de `x` entre `a` y `b` (recortado). */
export const tramo = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

/**
 * Curva cubic-bezier(x1, y1, x2, y2) evaluada en t (para que el scrub use las mismas
 * curvas que los tokens CSS, p. ej. --ease-curtain = (.65, 0, .25, 1)).
 */
export function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  const dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const d = dX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (X(t) - x) / d;
    }
    return Y(Math.min(1, Math.max(0, t)));
  };
}

export const easeTelon = bezier(0.65, 0, 0.25, 1);
export const easeEntrada = bezier(0.12, 0.7, 0.2, 1);
export const easeAcelera = bezier(0.45, 0, 0.75, 0.55);
