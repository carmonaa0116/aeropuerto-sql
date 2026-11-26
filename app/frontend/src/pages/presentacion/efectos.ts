import { useEffect, useRef, type RefObject } from 'react';
import { suscribirScroll, tramo } from '../../lib/scroll';
import { useReducedMotion } from '../../lib/movimiento';

/**
 * Entrada al aparecer: añade la clase `visto` (una sola vez) a cada `.aparece` dentro de `raiz`.
 * Un único IntersectionObserver por presentación; observa también lo que se monte después.
 */
export function useAparecer(raiz: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const r = raiz.current;
    if (!r) return;
    if (typeof IntersectionObserver === 'undefined') {
      r.querySelectorAll('.aparece').forEach((e) => e.classList.add('visto'));
      return;
    }
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('visto');
            io.unobserve(e.target);
          }
        }),
      { rootMargin: '0px 0px -12% 0px' },
    );
    const observar = () => r.querySelectorAll('.aparece:not(.visto)').forEach((e) => io.observe(e));
    observar();
    const mo = new MutationObserver(observar);
    mo.observe(r, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [raiz]);
}

/**
 * Progreso 0..1 de una sección a lo largo del scroll (para el scrub). La posición de la
 * sección se mide fuera del bucle (al montar y con ResizeObserver), nunca en cada fotograma.
 * `alPintar` recibe el progreso. `rango(top, alto, vh)` devuelve los scrollY de inicio y fin;
 * por defecto, de "la sección toca arriba" a "su final toca abajo" (escenas sticky).
 */
export type Rango = (top: number, alto: number, vh: number) => [number, number];
const RANGO_STICKY: Rango = (top, alto, vh) => [top, top + alto - vh];

export function useProgresoSeccion(ref: RefObject<HTMLElement | null>, alPintar: (p: number) => void, rango: Rango = RANGO_STICKY) {
  const reduce = useReducedMotion();
  const cb = useRef(alPintar);
  cb.current = alPintar;
  const rangoRef = useRef(rango);
  rangoRef.current = rango;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      cb.current(1);
      return;
    }
    let top = 0;
    let alto = 1;
    const medir = () => {
      const r = el.getBoundingClientRect();
      top = r.top + window.scrollY;
      alto = r.height;
    };
    medir();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    ro?.observe(document.body);
    const baja = suscribirScroll((s) => {
      const [a, b] = rangoRef.current(top, alto, s.vh);
      cb.current(tramo(s.y, a, b));
    });
    return () => {
      baja();
      ro?.disconnect();
    };
  }, [ref, reduce]);
}
