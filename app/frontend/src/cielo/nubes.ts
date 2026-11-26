/**
 * Nubes procedurales con <canvas> (sin imágenes externas). Mismo algoritmo que la
 * presentación (makeCloud): ~30 puffs con gradiente radial apilados en montículo de
 * base plana, sombreado inferior (source-atop) y base desvanecida (destination-in).
 * Se generan una vez por tema (6 variantes con semilla fija) y se reutilizan.
 */
import { rng } from './aleatorio';

export type TemaNube = 'dia' | 'noche';

interface Paleta {
  centro: string;
  medio: string;
  sombraMedia: string;
  sombraBase: string;
  borde?: string; // borde iluminado (noche: la luna desde arriba)
}

const PALETAS: Record<TemaNube, Paleta> = {
  dia: {
    centro: 'rgba(255,255,255,1)',
    medio: 'rgba(255,255,255,.93)',
    sombraMedia: 'rgba(176,198,226,.35)',
    sombraBase: 'rgba(116,146,190,.62)',
  },
  noche: {
    centro: 'rgba(122,140,178,1)',
    medio: 'rgba(98,116,156,.92)',
    sombraMedia: 'rgba(52,66,104,.45)',
    sombraBase: 'rgba(24,34,66,.78)',
    borde: 'rgba(214,226,250,.55)',
  },
};

function crearNube(semilla: number, tema: TemaNube, W = 760, H = 380, nPuffs = 34): string {
  const r = rng(semilla);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (!g) return '';
  const p = PALETAS[tema];
  const puffs: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < nPuffs; i++) {
    const t = r();
    const monticulo = 1 - Math.pow(2 * t - 1, 2);
    const rad = H * (0.13 + 0.17 * r()) * (0.5 + 0.75 * monticulo);
    puffs.push({ x: W * (0.12 + 0.76 * t), y: H * 0.74 - monticulo * H * 0.36 * r() - rad * 0.25, r: rad });
  }
  for (let i = 0; i < 12; i++) {
    const rad = H * (0.09 + 0.08 * r());
    puffs.push({ x: W * (0.1 + 0.8 * r()), y: H * 0.78 - rad * 0.2, r: rad });
  }
  puffs.sort((a, b) => a.y - b.y);
  for (const q of puffs) {
    const gr = g.createRadialGradient(q.x, q.y - q.r * 0.18, q.r * 0.05, q.x, q.y, q.r);
    gr.addColorStop(0, p.centro);
    gr.addColorStop(0.55, p.medio);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(q.x, q.y, q.r, 0, 7);
    g.fill();
  }
  // sombreado inferior
  g.globalCompositeOperation = 'source-atop';
  const sh = g.createLinearGradient(0, H * 0.3, 0, H * 0.88);
  sh.addColorStop(0, 'rgba(255,255,255,0)');
  sh.addColorStop(0.55, p.sombraMedia);
  sh.addColorStop(1, p.sombraBase);
  g.fillStyle = sh;
  g.fillRect(0, 0, W, H);
  // borde iluminado (solo noche)
  if (p.borde) {
    const lu = g.createLinearGradient(0, 0, 0, H * 0.45);
    lu.addColorStop(0, p.borde);
    lu.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lu;
    g.fillRect(0, 0, W, H);
  }
  // base desvanecida
  g.globalCompositeOperation = 'destination-in';
  const m = g.createLinearGradient(0, H * 0.7, 0, H * 0.9);
  m.addColorStop(0, '#fff');
  m.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = m;
  g.fillRect(0, 0, W, H);
  return c.toDataURL('image/png');
}

const SEMILLAS = [11, 23, 37, 41, 59, 67];
const cache = new Map<TemaNube, string[]>();

/** Las 6 variantes de nube del tema (se generan la primera vez y se guardan). */
export function spritesNube(tema: TemaNube): string[] {
  let s = cache.get(tema);
  if (!s) {
    s = SEMILLAS.map((semilla, i) => crearNube(semilla * 131, tema, 760, 380, 28 + i * 3));
    cache.set(tema, s);
  }
  return s;
}
