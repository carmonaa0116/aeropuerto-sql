import { useEffect, useRef, useState } from 'react';

/** true si el sistema pide una media query (se actualiza en vivo). */
export function useMediaQuery(q: string): boolean {
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setOk(mq.matches);
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [q]);
  return ok;
}

/** prefers-reduced-motion: sin balanceo, parallax de ratón, fly-bys ni contadores animados. */
export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** true la primera vez que el elemento entra en pantalla (y se queda en true). */
export function useInView<T extends Element>(margen = '0px 0px -10% 0px') {
  const ref = useRef<T | null>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || visto) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisto(true);
      return;
    }
    const io = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setVisto(true);
          io.disconnect();
        }
      },
      { rootMargin: margen },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [margen, visto]);
  return { ref, visto };
}

/**
 * Valor que sube de 0 a `destino` con curva ease-out (para contadores).
 * Con reduced-motion o sin `activo`, devuelve directamente el destino.
 */
export function useContador(destino: number, activo = true, duracion = 1600): number {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce || !activo ? destino : 0);
  useEffect(() => {
    if (reduce || !activo) {
      setV(destino);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const paso = (t: number) => {
      const p = Math.min(1, (t - t0) / duracion);
      setV(destino * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [destino, activo, duracion, reduce]);
  return v;
}
