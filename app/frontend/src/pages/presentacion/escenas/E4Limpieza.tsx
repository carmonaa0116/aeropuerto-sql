import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { E4, EMBUDO, EMBUDO_INICIO, FILTROS_SIN_DESCARTE } from '../contenido';
import { Escena } from '../Escena';
import { Detalle } from '../Detalle';
import { RutaEscalas } from '../RutaEscalas';
import { useProgresoSeccion, type Rango } from '../efectos';
import { formato, useCalidad } from '../vivo';
import { tramo } from '../../../lib/scroll';

// El embudo se rellena mientras sube por la pantalla: empieza al asomar por abajo
// y termina cuando su parte baja llega a dos tercios de la pantalla.
const RANGO_EMBUDO: Rango = (top, alto, vh) => [top - vh * 0.85, top + alto - vh * 0.66];
const FILAS = [{ filtro: 'Filas del BTS, enero de 2026', descartadas: 0, quedan: EMBUDO_INICIO }, ...EMBUDO];

/** E4 · Cómo se limpiaron: embudo (scrub) y cinco tarjetas de métodos con su antes → después. */
export function E4Limpieza() {
  const embudo = useRef<HTMLOListElement>(null);
  const barras = useRef<(HTMLDivElement | null)[]>([]);
  const textos = useRef<(HTMLDivElement | null)[]>([]);
  const calidad = useCalidad().data;

  useProgresoSeccion(
    embudo,
    (q) => {
      FILAS.forEach((f, k) => {
        const r = tramo(q, k / FILAS.length, (k + 0.9) / FILAS.length);
        const ancho = f.quedan / EMBUDO_INICIO;
        const previo = k ? FILAS[k - 1].quedan / EMBUDO_INICIO : 0;
        const b = barras.current[k];
        if (b) b.style.transform = `scaleX(${(previo + (ancho - previo) * r).toFixed(4)})`;
        const tx = textos.current[k];
        if (tx) tx.style.opacity = r.toFixed(3);
      });
    },
    RANGO_EMBUDO,
  );

  return (
    <Escena id={E4.id} kicker={E4.kicker} titular={E4.titular} lead={E4.lead}>
      <ol className="embudo" ref={embudo} aria-label="Embudo del BTS: filas que quedan tras cada filtro">
        {FILAS.map((f, k) => (
          <li key={f.filtro} className={'embudo-fila' + (k === 0 ? ' inicio' : '') + (k === FILAS.length - 1 ? ' final' : '')}>
            <div className="embudo-barra-caja" aria-hidden="true">
              <div
                className="embudo-barra"
                ref={(el) => {
                  barras.current[k] = el;
                }}
              />
            </div>
            <div
              className="embudo-texto"
              ref={(el) => {
                textos.current[k] = el;
              }}
            >
              {k > 0 && <span className="embudo-menos">−{formato(f.descartadas)}</span>}
              <span className="embudo-filtro">{f.filtro}</span>
              <b className="embudo-quedan">{formato(f.quedan)}</b>
            </div>
          </li>
        ))}
      </ol>
      <ul className="embudo-ceros" aria-label="Filtros que no descartan ninguna fila">
        {FILTROS_SIN_DESCARTE.map((x) => (
          <li key={x} className="tag">
            {x} · 0
          </li>
        ))}
      </ul>

      <div className="metodos">
        {E4.metodos.map((m, i) => {
          const resultado =
            calidad && m.resultado.startsWith('0 FALLO') ? `${formato(calidad.resumen.FALLO)} FALLO en la verificación` : m.resultado;
          return (
            <article key={m.titulo} className="metodo cristal aparece" style={{ ['--i' as string]: i }}>
              <span className="metodo-num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{m.titulo}</h3>
              <div className="antes-despues" aria-label={`Antes: ${m.antesDespues.antes}. Después: ${m.antesDespues.despues}`}>
                <span className="antes">{m.antesDespues.antes}</span>
                <span className="flecha" aria-hidden="true">
                  →
                </span>
                <span className="despues">{m.antesDespues.despues}</span>
              </div>
              <p className="metodo-resultado">{resultado}</p>
              <details className="metodo-como">
                <summary>Cómo</summary>
                <p>{m.problema}</p>
                <ul>
                  {m.tecnica.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </details>
            </article>
          );
        })}
      </div>
      <p className="escena-cta aparece">
        <Link to="/calidad" className="enlace-flecha">
          Ver la verificación de calidad <span aria-hidden="true">→</span>
        </Link>
      </p>
      {E4.detalle && (
        <Detalle titulo={E4.detalle.titulo} bloques={E4.detalle.bloques}>
          <h3>El pipeline, en orden</h3>
          <RutaEscalas pasos={E4.pipeline} etiqueta="Pipeline del proyecto" />
        </Detalle>
      )}
    </Escena>
  );
}
