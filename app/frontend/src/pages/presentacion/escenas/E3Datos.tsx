import { useState } from 'react';
import { Link } from 'react-router-dom';
import { esRespaldo } from '../../../api/cliente';
import { E3, TABLAS_ORIGEN, TIPOS_ORIGEN, type TipoOrigen } from '../contenido';
import { Escena } from '../Escena';
import { Detalle } from '../Detalle';
import { filasDe, formato, useCifras } from '../vivo';
import { Globo } from '../../../ilustraciones/Globo';

const ORDEN_TIPOS: TipoOrigen[] = ['real', 'real-sintetico', 'manual', 'derivado', 'sintetico'];

/**
 * E3 · De dónde salen los datos: las 21 tablas como etiquetas de equipaje, coloreadas por origen.
 * Pasar por una (ratón o teclado) muestra su ficha; cada etiqueta abre la tabla en el explorador.
 */
export function E3Datos() {
  const c = useCifras().data;
  const [sel, setSel] = useState('vuelo');
  const [tipo, setTipo] = useState<TipoOrigen | null>(null);
  const t = TABLAS_ORIGEN.find((x) => x.tabla === sel)!;
  const cuenta = (k: TipoOrigen) => TABLAS_ORIGEN.filter((x) => x.tipo === k).length;

  return (
    <Escena id={E3.id} kicker={E3.kicker} titular={E3.titular} lead={E3.lead}>
      <Globo className="e3-globo aparece" />
      <div className="e3-rejilla">
        <div>
          <ul className="e3-leyenda aparece" aria-label="Tipos de origen (pulsa para resaltar)">
            {ORDEN_TIPOS.map((k) => (
              <li key={k}>
                <button
                  type="button"
                  className={`e3-tipo o-${k}`}
                  aria-pressed={tipo === k}
                  onClick={() => setTipo((v) => (v === k ? null : k))}
                >
                  <span className="e3-muestra" aria-hidden="true" />
                  {TIPOS_ORIGEN[k]} <b>{cuenta(k)}</b>
                </button>
              </li>
            ))}
          </ul>
          <ul className="etiquetas" aria-label="Las 21 tablas">
            {TABLAS_ORIGEN.map((x, i) => (
              <li key={x.tabla} className="aparece" style={{ ['--i' as string]: Math.min(i, 14) * 0.5 }}>
                <Link
                  to={`/explorador/${x.tabla}`}
                  className={`etiqueta o-${x.tipo}` + (sel === x.tabla ? ' elegida' : '') + (tipo && tipo !== x.tipo ? ' atenuada' : '')}
                  onMouseEnter={() => setSel(x.tabla)}
                  onFocus={() => setSel(x.tabla)}
                  aria-describedby="e3-ficha"
                >
                  <span className="etiqueta-tabla">{x.tabla}</span>
                  <span className="etiqueta-tipo">{TIPOS_ORIGEN[x.tipo]}</span>
                  <span className="etiqueta-filas">{formato(filasDe(c, x.tabla, x.filas))}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {/* La clase NO cambia con la tabla elegida: useAparecer le añade `visto` a mano y React la borraría
            al reescribir className. El color del origen va por estilo (--c). */}
        <aside
          id="e3-ficha"
          className="e3-ficha cristal aparece"
          aria-live="polite"
          style={{ ['--i' as string]: 3, ['--c' as string]: `var(--o-${t.tipo})` }}
        >
          <span className="e3-ficha-tipo">{TIPOS_ORIGEN[t.tipo]}</span>
          <h3>
            <code>{t.tabla}</code>
          </h3>
          <p className="e3-ficha-filas">
            <b>{formato(filasDe(c, t.tabla, t.filas))}</b> filas {c ? <span className="vivo">{esRespaldo(c) ? 'guardado' : 'en vivo'}</span> : null}
          </p>
          <dl>
            <dt>Fuente</dt>
            <dd>{t.fuente}</dd>
            <dt>Cómo se generó</dt>
            <dd>
              <code>{t.generacion}</code>
            </dd>
          </dl>
          <Link to={`/explorador/${t.tabla}`} className="enlace-flecha">
            Ver {t.tabla} en el explorador <span aria-hidden="true">→</span>
          </Link>
        </aside>
      </div>

      <div className="e3-fuentes aparece">
        <ul className="e3-reales" aria-label="Fuentes reales">
          {E3.fuentesReales.map((f) => (
            <li key={f.nombre}>
              <b>{f.nombre}</b> <span>{f.tablas}</span>
            </li>
          ))}
        </ul>
        <p className="e3-sinteticos">{E3.sinteticos}</p>
      </div>
      {E3.detalle && <Detalle titulo={E3.detalle.titulo} bloques={E3.detalle.bloques} />}
    </Escena>
  );
}
