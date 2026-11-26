import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { E2, type Fase } from '../contenido';
import { Cabecera } from '../Escena';
import { Detalle } from '../Detalle';
import { useProgresoSeccion } from '../efectos';
import { useMediaQuery, useReducedMotion } from '../../../lib/movimiento';
import { tramo } from '../../../lib/scroll';

/**
 * E2 · Fases del proyecto como ruta de vuelo.
 * Escritorio: escena fijada (sticky); la línea se dibuja con el scroll, el avión avanza por
 * las 7 escalas y la tarjeta de la escala alcanzada se despliega (scrub, reversible).
 * Móvil o reduced-motion: lista vertical con todas las tarjetas.
 */

const N = E2.fases.length;
const W = 1000;
const H = 230;
// Escalas a lo largo de una onda suave
const PUNTOS = E2.fases.map((_, i) => ({ x: 50 + (i * (W - 100)) / (N - 1), y: i % 2 ? 150 : 95 }));

/** Curva suave que pasa por todos los puntos (Catmull-Rom → Bézier). */
function trazado(p: { x: number; y: number }[]) {
  let d = `M ${p[0].x} ${p[0].y}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)];
    const b = p[i];
    const c = p[i + 1];
    const e = p[Math.min(p.length - 1, i + 2)];
    d += ` C ${b.x + (c.x - a.x) / 6} ${b.y + (c.y - a.y) / 6}, ${c.x - (e.x - b.x) / 6} ${c.y - (e.y - b.y) / 6}, ${c.x} ${c.y}`;
  }
  return d;
}
const D = trazado(PUNTOS);

function Tarjeta({ f, i, activa }: { f: Fase; i: number; activa?: boolean }) {
  return (
    <article className={'fase-tarjeta cristal' + (activa ? ' activa' : '')}>
      <div className="fase-cab">
        <span className="fase-num">{String(i + 1).padStart(2, '0')}</span>
        <span className="fase-fecha">{f.fecha}</span>
      </div>
      <h3>{f.titulo}</h3>
      <p className="fase-hecho">{f.hecho}</p>
      <dl className="fase-dl">
        {f.problema && (
          <div>
            <dt>Problema</dt>
            <dd>{f.problema}</dd>
          </div>
        )}
        <div>
          <dt>Decisión</dt>
          <dd>{f.decision}</dd>
        </div>
      </dl>
      <p className="fase-resultado">{f.resultado}</p>
    </article>
  );
}

function RutaFija() {
  const pista = useRef<HTMLDivElement>(null);
  const linea = useRef<SVGPathElement>(null);
  const trazo = useRef<SVGPathElement>(null);
  const avion = useRef<SVGGElement>(null);
  const [activa, setActiva] = useState(0);
  const activaRef = useRef(0);
  // muestras de la curva: posición y ángulo cada pocos px, y longitud de cada escala
  const geo = useRef<{ len: number; muestras: { x: number; y: number; a: number }[]; escalas: number[] } | null>(null);

  useLayoutEffect(() => {
    const p = linea.current;
    if (!p) return;
    const len = p.getTotalLength();
    const M = 400;
    const muestras = Array.from({ length: M + 1 }, (_, k) => {
      const l = (k / M) * len;
      const a = p.getPointAtLength(Math.max(0, l - 2));
      const b = p.getPointAtLength(Math.min(len, l + 2));
      const c = p.getPointAtLength(l);
      return { x: c.x, y: c.y, a: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    });
    // longitud de cada escala = muestra más cercana a su punto
    const escalas = PUNTOS.map((q) => {
      let mejor = 0;
      let dmin = Infinity;
      muestras.forEach((m, k) => {
        const d = (m.x - q.x) ** 2 + (m.y - q.y) ** 2;
        if (d < dmin) {
          dmin = d;
          mejor = k;
        }
      });
      return (mejor / M) * len;
    });
    geo.current = { len, muestras, escalas };
    if (trazo.current) {
      trazo.current.style.strokeDasharray = `${len}`;
      trazo.current.style.strokeDashoffset = `${len}`;
    }
  }, []);

  useProgresoSeccion(pista, (p) => {
    const g = geo.current;
    if (!g) return;
    const t = tramo(p, 0.03, 0.95) * (N - 1); // 0..6 entre escalas
    const k = Math.min(N - 2, Math.floor(t));
    const f = t - k;
    // entre escalas: avanza deprisa y se para un momento en cada una
    const suave = f < 0.15 ? 0 : f > 0.85 ? 1 : (f - 0.15) / 0.7;
    const l = g.escalas[k] + (g.escalas[k + 1] - g.escalas[k]) * suave;
    const m = g.muestras[Math.round((l / g.len) * (g.muestras.length - 1))];
    avion.current?.setAttribute('transform', `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) rotate(${m.a.toFixed(1)})`);
    if (trazo.current) trazo.current.style.strokeDashoffset = `${(g.len - l).toFixed(1)}`;
    const nueva = Math.min(N - 1, Math.floor(t + 0.5));
    if (nueva !== activaRef.current) {
      activaRef.current = nueva;
      setActiva(nueva);
    }
  });

  return (
    <div className="fases-pista" ref={pista} style={{ ['--n' as string]: N }}>
      <div className="fases-fijo">
        <div className="escena-dentro fases-dentro">
          <Cabecera idTitulo={`t-${E2.id}`} kicker={E2.kicker} titular={E2.titular} lead={E2.lead} />
          <div className="fases-ruta" aria-hidden="true">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
              <path ref={linea} d={D} className="ruta-base" />
              <path ref={trazo} d={D} className="ruta-trazo" />
              {PUNTOS.map((q, i) => (
                <g key={i} className={'escala' + (i <= activa ? ' alcanzada' : '') + (i === activa ? ' actual' : '')} transform={`translate(${q.x} ${q.y})`}>
                  <circle r="16" className="escala-halo" />
                  <circle r="7" className="escala-punto" />
                  <text y={i % 2 ? 38 : -26} className="escala-fecha">
                    {E2.fases[i].fecha}
                  </text>
                  <text y={i % 2 ? 56 : -44} className="escala-tit">
                    {E2.fases[i].titulo}
                  </text>
                </g>
              ))}
              <g ref={avion} transform={`translate(${PUNTOS[0].x} ${PUNTOS[0].y})`}>
                <use href="#jet" x="-56" y="-19" width="112" height="37" style={{ ['--tail' as string]: '#d9481a', ['--stripe' as string]: '#0d2a4a' }} />
              </g>
            </svg>
          </div>
          <div className="fases-escenario" aria-hidden="true">
            {E2.fases.map((f, i) => (
              <div key={i} className={'fases-hueco' + (i === activa ? ' visible' : i < activa ? ' pasada' : '')}>
                <Tarjeta f={f} i={i} activa={i === activa} />
              </div>
            ))}
          </div>
          <p className={'fases-remate' + (activa === N - 1 ? ' visible' : '')}>{E2.remate}</p>
          {/* para lectores de pantalla: todas las escalas, en orden */}
          <ol className="sr-only">
            {E2.fases.map((f, i) => (
              <li key={i}>
                {f.fecha}, {f.titulo}: {f.hecho} {f.problema ? `Problema: ${f.problema}` : ''} Decisión: {f.decision}. Resultado: {f.resultado}.
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

function ListaVertical() {
  return (
    <div className="escena-dentro">
      <Cabecera idTitulo={`t-${E2.id}`} kicker={E2.kicker} titular={E2.titular} lead={E2.lead} />
      <ol className="fases-lista">
        {E2.fases.map((f, i) => (
          <li key={i} className="aparece">
            <span className="fases-lista-punto" aria-hidden="true" />
            <Tarjeta f={f} i={i} />
          </li>
        ))}
      </ol>
      <p className="fases-remate visible">{E2.remate}</p>
    </div>
  );
}

export function E2Fases() {
  const movil = useMediaQuery('(max-width: 820px)');
  const reduce = useReducedMotion();
  const fijo = !movil && !reduce;
  const detalle = useMemo(() => E2.detalle!, []);
  return (
    <section id={E2.id} className={'escena escena-fases' + (fijo ? ' fija' : '')} aria-labelledby={`t-${E2.id}`}>
      {fijo ? <RutaFija /> : <ListaVertical />}
      <div className="escena-dentro escena-pie">
        <Detalle titulo={detalle.titulo} bloques={detalle.bloques} />
      </div>
    </section>
  );
}
