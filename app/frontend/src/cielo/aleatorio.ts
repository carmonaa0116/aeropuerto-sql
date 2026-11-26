/** Generador pseudoaleatorio con semilla (mulberry32): mismas nubes en cada carga. */
export function rng(semilla: number): () => number {
  let a = semilla | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Número aleatorio en [a, b) con el generador dado. */
export const entre = (r: () => number, a: number, b: number) => a + (b - a) * r();
