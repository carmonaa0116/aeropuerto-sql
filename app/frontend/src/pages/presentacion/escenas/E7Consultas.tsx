import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { esRespaldo } from '../../../api/cliente';
import { E7, ESCALAS, VISTAS_MAPA, type VistaMapa } from '../contenido';
import { Escena } from '../Escena';
import { Detalle } from '../Detalle';
import { MapaRutas } from '../MapaRutas';
import { formato, useConsulta, useEscalas, useMapa, useQ03 } from '../vivo';
import { useMediaQuery, useReducedMotion } from '../../../lib/movimiento';

/**
 * 06 · Las consultas (constante E7 de contenido.ts).
 * Mapa con las rutas reales y, encima, las consultas con geografía: Q02 (cuartiles de retraso),
 * Q05 (rachas de días malos) y Q06 (escalas desde ATL el 15-01-2026). Debajo, el dato de Q03
 * y las diez consultas, cada una enlazada a su página.
 * Se carga con lazy() (d3-geo y el contorno de EE. UU. no pesan en la primera pantalla) y
 * pide los datos cuando la escena está a una pantalla de distancia (Q06 tarda unos segundos).
 */
export default function E7Consultas() {
  const reduce = useReducedMotion();
  const movil = useMediaQuery('(max-width: 640px)');
  const raiz = useRef<HTMLDivElement>(null);
  const [cerca, setCerca] = useState(false);
  const [vista, setVista] = useState<VistaMapa['id']>('red');

  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setCerca(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setCerca(true);
          io.disconnect();
        }
      },
      { rootMargin: '120% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const mapa = useMapa(cerca);
  const q02 = useConsulta('q02', cerca);
  const q05 = useConsulta('q05', cerca);
  const escalas = useEscalas(cerca && !!mapa.data); // Q06 tarda: que no compita con la red
  const q03 = useQ03();

  const v = VISTAS_MAPA.find((x) => x.id === vista)!;
  const pct = Number(q03.data?.filas[0]?.pct_cascada ?? E7.destacado.pct.respaldo);

  // Cómo va cada capa (para el texto de la ficha)
  const estadoVista = (() => {
    if (vista === 'red') return mapa;
    if (vista === 'q02') return q02;
    if (vista === 'q05') return q05;
    return escalas;
  })();
  const ms = (estadoVista.data as { ms?: number } | undefined)?.ms;

  const etiquetaMapa = (() => {
    const base = mapa.data
      ? `Mapa de Estados Unidos con ${formato(mapa.data.rutas.length)} rutas con vuelos entre ${formato(mapa.data.aeropuertos.length)} aeropuertos.`
      : 'Mapa de Estados Unidos con las rutas con vuelos (cargando).';
    return `${base} Capa: ${v.pestana}. ${v.lectura}`;
  })();

  // Pestañas con flechas (patrón tablist)
  const pestanas = useRef<(HTMLButtonElement | null)[]>([]);
  const teclas = (e: KeyboardEvent, i: number) => {
    const n = VISTAS_MAPA.length;
    const destino = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (destino < 0) return;
    e.preventDefault();
    setVista(VISTAS_MAPA[destino].id);
    pestanas.current[destino]?.focus();
  };

  return (
    <Escena id={E7.id} kicker={E7.kicker} titular={E7.titular} lead={E7.lead}>
      <div className="e7" ref={raiz}>
        <div className="e7-pestanas aparece" role="tablist" aria-label="Capas del mapa" style={{ ['--i' as string]: 3 }}>
          {VISTAS_MAPA.map((x, i) => (
            <button
              key={x.id}
              ref={(el) => {
                pestanas.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`e7-tab-${x.id}`}
              aria-selected={vista === x.id}
              aria-controls="e7-panel"
              tabIndex={vista === x.id ? 0 : -1}
              className="e7-pestana"
              onClick={() => setVista(x.id)}
              onKeyDown={(e) => teclas(e, i)}
            >
              {x.pestana}
            </button>
          ))}
        </div>

        <div className="e7-rejilla" id="e7-panel" role="tabpanel" aria-labelledby={`e7-tab-${vista}`}>
          <div className="e7-mapa cristal denso aparece" style={{ ['--i' as string]: 4 }}>
            {mapa.isError ? (
              <div className="e7-estado" role="status">
                <p>No se ha podido leer la red de rutas de la base de datos.</p>
                <button type="button" className="boton peque" onClick={() => mapa.refetch()}>
                  Reintentar
                </button>
              </div>
            ) : (
              <MapaRutas
                datos={mapa.data}
                vista={vista}
                q02={q02.data?.filas}
                q05={q05.data?.filas}
                escalas={escalas.data}
                reduce={reduce}
                etiqueta={etiquetaMapa}
                movil={movil}
              />
            )}
            {vista === 'q02' && (
              <ol className="e7-leyenda" aria-label="Cuartiles de retraso medio">
                <li>
                  <i style={{ background: '#d9481a' }} />1 · más retraso
                </li>
                <li>
                  <i style={{ background: '#e09a00' }} />2
                </li>
                <li>
                  <i style={{ background: '#4f95dc' }} />3
                </li>
                <li>
                  <i style={{ background: '#1d5fa8' }} />4 · más puntual
                </li>
              </ol>
            )}
            {vista === 'q06' && (
              <ul className="e7-leyenda" aria-label="Leyenda de Q06">
                <li>
                  <i className="linea a" />
                  ATL → escala
                </li>
                <li>
                  <i className="linea b" />
                  escala → destino
                </li>
              </ul>
            )}
          </div>

          <aside className="e7-ficha cristal aparece" aria-live="polite" style={{ ['--i' as string]: 5 }}>
            <span className="e7-tecnica">{v.tecnica}</span>
            <h3>{v.pregunta}</h3>
            <p className="e7-lectura">{v.lectura}</p>
            {resumen(vista)}
            <p className="e7-medida">
              {estadoVista.isFetching && !estadoVista.data
                ? vista === 'q06'
                  ? 'Ejecutando Q06 en vivo (tarda unos segundos)…'
                  : 'Consultando la base de datos…'
                : estadoVista.isError
                  ? 'Sin conexión con la base de datos.'
                  : ms != null
                    ? esRespaldo(estadoVista.data)
                      ? `Datos guardados de la base de datos real (${formato(ms)} ms al medirlos)`
                      : `En vivo · ${formato(ms)} ms en la base de datos`
                    : ''}
            </p>
            {v.consulta ? (
              <Link to={`/consultas/${v.consulta}`} className="boton enlace-flecha">
                Abrir {v.consulta.toUpperCase()} con su SQL <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <Link to="/explorador/ruta" className="boton enlace-flecha">
                Ver la tabla ruta <span aria-hidden="true">→</span>
              </Link>
            )}
          </aside>
        </div>
        <p className="e7-nota aparece">{E7.fueraDelMapa}</p>

        <div className="e7-q03 cristal aparece" style={{ ['--i' as string]: 6 }}>
          <b>
            {q03.data ? `${formato(pct, 1)} %` : `≈ ${formato(E7.destacado.pct.respaldo)} %`}
          </b>
          <p>
            {E7.destacado.texto}{' '}
            <Link to="/consultas/q03" className="e7-q03-enlace">
              Q03 · LAG por aeronave
            </Link>
          </p>
        </div>

        <ul className="e7-lista aparece" aria-label="Las diez consultas" style={{ ['--i' as string]: 7 }}>
          {ESCALAS.map((q) => (
            <li key={q.id}>
              <Link to={`/consultas/${q.id}`} className="e7-consulta">
                <span className="e7-num">{q.numero}</span>
                <span className="e7-corto">{q.corto}</span>
                <span className="e7-tec">{q.tecnica}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="e7-cta aparece">
          <Link to="/consultas" className="boton primario">
            {E7.cta}
          </Link>
        </p>
        {E7.detalle && <Detalle titulo={E7.detalle.titulo} bloques={E7.detalle.bloques} />}
      </div>
    </Escena>
  );

  function resumen(vi: VistaMapa['id']) {
    if (vi === 'red') {
      const d = mapa.data;
      if (!d) return null;
      const vuelos = d.rutas.reduce((s, r) => s + r[2], 0);
      const top = d.rutas[0];
      return (
        <ul className="e7-datos">
          <li>
            <b>{formato(d.rutas.length)}</b> rutas con vuelos
          </li>
          <li>
            <b>{formato(d.aeropuertos.length)}</b> aeropuertos
          </li>
          <li>
            <b>{formato(vuelos)}</b> vuelos
          </li>
          {top && (
            <li>
              La más volada: <b>{top[0]} → {top[1]}</b> ({formato(top[2])})
            </li>
          )}
        </ul>
      );
    }
    if (vi === 'q02') {
      const peores = (q02.data?.filas ?? []).filter((f) => Number(f.cuartil) === 1);
      if (!peores.length) return null;
      return (
        <p className="e7-datos-linea">
          Peor cuartil ({peores.length}): {peores.map((f) => `${f.codigo_iata} ${formato(Number(f.retraso_medio_min), 1)} min`).join(' · ')}
        </p>
      );
    }
    if (vi === 'q05') {
      const filas = (q05.data?.filas ?? []).slice(0, 3);
      if (!filas.length) return null;
      return (
        <ul className="e7-datos">
          {filas.map((f, i) => (
            <li key={i}>
              <b>{String(f.codigo_iata)}</b>: {String(f.dias_seguidos)} días seguidos ({fechaCorta(String(f.inicio))} – {fechaCorta(String(f.fin))}), {formato(Number(f.retraso_medio_racha), 1)} min de media
            </li>
          ))}
        </ul>
      );
    }
    const d = escalas.data;
    if (!d) return null;
    const ej = d.itinerarios[0];
    const escalasDistintas = new Set(d.itinerarios.map((x) => x.escala).filter(Boolean)).size;
    return (
      <ul className="e7-datos">
        <li>
          <b>{d.itinerarios.length}</b> destinos con escala en <b>{escalasDistintas}</b> aeropuertos
        </li>
        {ej && (
          <li>
            El más rápido: <b>{d.origen} → {ej.escala ?? '—'} → {ej.destino}</b> en {Math.floor(ej.duracion_min / 60)} h {ej.duracion_min % 60} min ({ej.vuelos.join(' + ')})
          </li>
        )}
      </ul>
    );
  }
}

function fechaCorta(iso: string) {
  const [, m, d] = iso.slice(0, 10).split('-');
  return `${Number(d)}/${Number(m)}`;
}
