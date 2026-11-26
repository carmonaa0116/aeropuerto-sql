import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJson } from '../../../api/cliente';
import type { RespuestaModelo } from '../../../api/tipos';
import { E5 } from '../contenido';
import { Escena } from '../Escena';
import { Detalle } from '../Detalle';
import { formato } from '../vivo';
import { Diagrama } from '../../Modelo';
import { Stat } from '../../../ui/Stat';
import { useMediaQuery } from '../../../lib/movimiento';

/**
 * 02 · Modelo ER (constante E5 de contenido.ts). El mismo diagrama de /modelo (React Flow + dagre,
 * con las FK reales de /api/modelo), incrustado en la presentación. Pulsar una tabla resalta sus
 * relaciones y muestra una ficha corta; la ficha completa está en /modelo?tabla=…
 * Se carga con lazy() desde Presentacion.tsx para que React Flow no pese en la primera pantalla.
 */
export default function E5Modelo() {
  const q = useQuery({
    queryKey: ['modelo'], // misma caché que la página /modelo
    queryFn: ({ signal }) => getJson<RespuestaModelo>('/api/modelo', signal),
    staleTime: 10 * 60_000,
    retry: false,
  });
  const tactil = useMediaQuery('(pointer: coarse)');
  const [activa, setActiva] = useState('vuelo');
  const m = q.data;
  const t = m?.tablas.find((x) => x.nombre === activa);
  // una tabla puede tener dos FK hacia la misma (se lista una vez)
  const apuntaA = t ? [...new Set(t.fks.map((f) => f.tablaRef))] : [];
  const laReferencian = t ? [...new Set(t.referenciadaPor.map((r) => r.tabla))] : [];

  const cifras = [
    { etiqueta: 'tablas', valor: m?.resumen.tablas ?? 21 },
    { etiqueta: 'claves foráneas', valor: m?.resumen.clavesForaneas ?? E5.cifras[0].valor },
    { etiqueta: 'CHECK', valor: m?.resumen.checks ?? E5.cifras[1].valor },
  ];

  return (
    <Escena id={E5.id} kicker={E5.kicker} titular={E5.titular} lead={E5.lead}>
      <div className="e5-cifras aparece" style={{ ['--i' as string]: 3 }}>
        {cifras.map((c, i) => (
          <Stat key={c.etiqueta} valor={c.valor} etiqueta={c.etiqueta} acento={i === 1} />
        ))}
      </div>

      <div className="e5-rejilla">
        <div>
          <div className="e5-diagrama cristal aparece" style={{ ['--i' as string]: 4 }}>
            {m ? (
              <Diagrama m={m} activa={activa} onActiva={setActiva} incrustado tactil={tactil} />
            ) : (
              <div className="e5-estado" role="status">
                {q.isError ? (
                  <>
                    <p>No se ha podido leer el modelo de la base de datos.</p>
                    <button type="button" className="boton peque" onClick={() => q.refetch()}>
                      Reintentar
                    </button>
                  </>
                ) : (
                  <p>Leyendo INFORMATION_SCHEMA…</p>
                )}
              </div>
            )}
          </div>
          <p className="e5-ayuda aparece">
            {tactil
              ? 'Toca una tabla para acercarte a ella y a sus relaciones. Para moverte libremente, abre el modelo completo.'
              : 'Pulsa una tabla para acercarte a ella y a sus relaciones. Arrastra para moverte; el zoom va con los botones (el último enseña el modelo entero).'}
          </p>
        </div>

        <aside className="e5-ficha cristal aparece" aria-live="polite" style={{ ['--i' as string]: 5 }}>
          {t ? (
            <>
              <div className="e5-ficha-cab">
                <span className="e5-ficha-bloque">{t.bloque}</span>
                <h3>
                  <code>{t.nombre}</code>
                </h3>
                <span className="e5-ficha-filas">
                  {t.filasEstimadas != null && <>≈ {formato(t.filasEstimadas)} filas · </>}
                  {t.columnas.length} columnas
                </span>
              </div>
              <dl className="e5-ficha-rel">
                <div>
                  <dt>Apunta a ({apuntaA.length})</dt>
                  <dd>{apuntaA.length ? apuntaA.map((n) => <RelTabla key={n} nombre={n} onElegir={setActiva} />) : '—'}</dd>
                </div>
                <div>
                  <dt>La referencian ({laReferencian.length})</dt>
                  <dd>{laReferencian.length ? laReferencian.map((n) => <RelTabla key={n} nombre={n} onElegir={setActiva} />) : '—'}</dd>
                </div>
              </dl>
              <Link to={`/modelo?tabla=${t.nombre}`} className="enlace-flecha">
                Ficha completa de {t.nombre} <span aria-hidden="true">→</span>
              </Link>
            </>
          ) : (
            <p className="e5-ficha-vacia">Pulsa una tabla del diagrama para ver su ficha.</p>
          )}
        </aside>
      </div>

      <p className="escena-cta aparece">
        <Link to="/modelo" className="enlace-flecha">
          {E5.cta} <span aria-hidden="true">→</span>
        </Link>
      </p>
      {E5.detalle && (
        <Detalle titulo={E5.detalle.titulo} bloques={E5.detalle.bloques}>
          <h3>Decisiones del modelo</h3>
          <ul>
            {E5.decisiones.map((d) => (
              <li key={d.titulo}>
                <b>{d.titulo}:</b> {d.texto}
              </li>
            ))}
          </ul>
        </Detalle>
      )}
    </Escena>
  );
}

function RelTabla({ nombre, onElegir }: { nombre: string; onElegir: (t: string) => void }) {
  return (
    <button type="button" className="e5-rel" onClick={() => onElegir(nombre)}>
      {nombre}
    </button>
  );
}
