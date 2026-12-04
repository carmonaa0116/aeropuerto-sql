import { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ErrorApi, getJson } from '../api/cliente';
import type { MetaConsulta, Salud } from '../api/tipos';
import { Sky } from '../cielo/Sky';
import { Jet, JetDefs } from '../ilustraciones/Jet';
import { SECCIONES, claveTramo, indiceSeccion, numeroSeccion } from '../lib/secciones';
import { ProveedorToasts } from '../ui/Toast';
import { BotonTema } from './BotonTema';
import { REPO_GITHUB } from './Markdown';

const LINKEDIN = 'https://www.linkedin.com/in/alejandro-carmona-rodero-03b204321';

function useConsultas() {
  return useQuery({
    queryKey: ['consultas'],
    queryFn: ({ signal }) => getJson<MetaConsulta[]>('/api/consultas', signal),
    staleTime: Infinity,
  });
}

function EstadoConexion() {
  const salud = useQuery({
    queryKey: ['salud'],
    queryFn: ({ signal }) => getJson<Salud>('/api/salud', signal),
    refetchInterval: 30_000,
    retry: false,
  });
  if (salud.isPending) return <span className="chip">Conectando…</span>;
  if (salud.isError) {
    // Sin API detrás (p. ej. la web en Vercel): no es un fallo, se enseñan los datos guardados
    if (salud.error instanceof ErrorApi && salud.error.status === 0)
      return (
        <span className="chip" title="La API no está disponible: el inicio, el modelo ER y las consultas de la presentación usan datos guardados de la base de datos real.">
          Sin conexión · datos guardados
        </span>
      );
    return (
      <span className="chip err" title={(salud.error as Error).message}>
        Sin conexión con la API o MySQL
      </span>
    );
  }
  const demo = salud.data.demo;
  return (
    <>
      <span className="chip ok" title="Usuario de solo lectura app_ro">
        {salud.data.servidor} {salud.data.version.split('-')[0]}
      </span>
      {demo && (
        <span
          className="chip"
          title={[
            demo.muestra ? `Muestra de la base de datos: vuelos del ${diaCorto(demo.desde)} al ${diaCorto(demo.hasta)} de enero de 2026 (la completa tiene el mes entero).` : '',
            demo.soloLectura ? 'Solo lectura: el CRUD y el asistente simulan con ROLLBACK, sin guardar cambios.' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          Demo online{demo.muestra ? ` · ${diaCorto(demo.desde)}-${diaCorto(demo.hasta)} ene` : ''}
          {demo.soloLectura ? ' · solo lectura' : ''}
        </span>
      )}
    </>
  );
}

/** "2026-01-11" -> "11" */
const diaCorto = (d: string) => String(Number(d.slice(8, 10)));

/**
 * Cápsula que se desliza hasta el enlace activo (aria-current="page") dentro de `cont`.
 * eje 'y' en la lateral; eje 'x' en la píldora móvil.
 */
function useCapsula(eje: 'x' | 'y', deps: unknown[]) {
  const cont = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ a: number; b: number; l: number; t: number } | null>(null);
  useLayoutEffect(() => {
    const medir = () => {
      const c = cont.current;
      const a = c?.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!c || !a) return setPos(null);
      setPos({ a: a.offsetLeft, b: a.offsetTop, l: a.offsetWidth, t: a.offsetHeight });
      if (eje === 'x') {
        const izq = a.offsetLeft - (c.clientWidth - a.offsetWidth) / 2;
        c.scrollTo({ left: Math.max(0, izq), behavior: 'smooth' });
      }
    };
    medir();
    const c = cont.current;
    if (!c || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(medir);
    ro.observe(c);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  const estilo = pos
    ? { transform: `translate(${pos.a}px, ${pos.b}px)`, width: pos.l, height: pos.t, opacity: 1 }
    : { opacity: 0 };
  return { cont, estilo };
}

function NavLateral() {
  const { pathname } = useLocation();
  const lista = useConsultas();
  const enConsultas = pathname.startsWith('/consultas');
  const [abiertoManual, setAbiertoManual] = useState(false);
  const abierto = enConsultas || abiertoManual;
  const { cont, estilo } = useCapsula('y', [pathname, abierto, lista.data]);

  return (
    <nav className="lateral" aria-label="Secciones">
      <NavLink to="/" className="marca" end aria-label="Aeropuerto · SQL avanzado (inicio)">
        <span className="marca-avion" aria-hidden="true">
          <Jet sombra={false} />
        </span>
        <span className="marca-texto">
          <strong>Aeropuerto</strong>
          <span>SQL · MySQL 8 · 21 tablas</span>
        </span>
      </NavLink>
      <div className="nav" ref={cont}>
        <span className="nav-capsula" style={estilo} aria-hidden="true" />
        {SECCIONES.map((s, i) => (
          <div key={s.ruta} className="nav-grupo">
            {s.ruta === '/consultas' ? (
              <div className={`nav-fila${enConsultas ? ' en-seccion' : ''}`}>
                <NavLink to={s.ruta} end>
                  <span className="nav-num">{numeroSeccion(i)}</span>
                  {s.titulo}
                </NavLink>
                <button
                  type="button"
                  className="nav-plegar"
                  aria-expanded={abierto}
                  aria-controls="nav-consultas"
                  aria-label={abierto ? 'Ocultar la lista de consultas' : 'Mostrar la lista de consultas'}
                  onClick={() => setAbiertoManual((v) => !v)}
                  disabled={enConsultas}
                >
                  <svg viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            ) : (
              <NavLink to={s.ruta} end={i === 0}>
                <span className="nav-num">{numeroSeccion(i)}</span>
                {s.titulo}
              </NavLink>
            )}
            {i === 0 && (
              <div className="sub">
                <NavLink to="/readme">
                  <span className="num">MD</span>
                  <span className="sub-tit">README</span>
                </NavLink>
              </div>
            )}
            {s.ruta === '/consultas' && (
              <div className="sub" id="nav-consultas" hidden={!abierto}>
                {lista.data?.map((m) => (
                  <NavLink key={m.id} to={`/consultas/${m.id}`} title={m.titulo}>
                    <span className="num">{m.numero}</span>
                    <span className="sub-tit">{m.titulo}</span>
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </nav>
  );
}

function NavMovil() {
  const { pathname } = useLocation();
  const { cont, estilo } = useCapsula('x', [pathname]);
  return (
    <nav className="nav-movil" aria-label="Secciones (móvil)">
      <div className="nav-movil-pista" ref={cont}>
        <span className="nav-capsula" style={estilo} aria-hidden="true" />
        {SECCIONES.map((s, i) => (
          <NavLink key={s.ruta} to={s.ruta} end={i === 0}>
            {s.corto}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** En la presentación (/) no hay lateral: la navegación va en la barra superior. */
function NavBarra() {
  const { pathname } = useLocation();
  const { cont, estilo } = useCapsula('x', [pathname]);
  return (
    <nav className="nav-barra" aria-label="Secciones">
      <div className="nav-barra-pista" ref={cont}>
        <span className="nav-capsula" style={estilo} aria-hidden="true" />
        {SECCIONES.map((s, i) => (
          <NavLink key={s.ruta} to={s.ruta} end={i === 0}>
            {s.corto}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function MarcaBarra() {
  return (
    <span className="marca-barra" aria-hidden="true">
      <span className="marca-avion">
        <Jet sombra={false} />
      </span>
      <strong>Aeropuerto</strong>
    </span>
  );
}

function Migas() {
  const { pathname } = useLocation();
  const lista = useConsultas();
  const i = indiceSeccion(pathname);
  const idConsulta = pathname.match(/^\/consultas\/([^/]+)/)?.[1];
  const consulta = lista.data?.find((m) => m.id === idConsulta);
  const tabla = pathname.match(/^\/explorador\/([^/]+)/)?.[1];
  return (
    <nav className="migas" aria-label="Estás en">
      <ol>
        {i < 0 ? (
          <li>
            <span className="kicker">404 · Fuera de ruta</span>
          </li>
        ) : (
          <li>
            <span className="kicker">
              {numeroSeccion(i)} · {SECCIONES[i].titulo}
            </span>
          </li>
        )}
        {consulta && <li aria-current="page">{consulta.numero}</li>}
        {tabla && <li aria-current="page">{decodeURIComponent(tabla)}</li>}
        {pathname === '/readme' && <li aria-current="page">README</li>}
      </ol>
    </nav>
  );
}

function Pie() {
  return (
    <footer className="pie">
      <span>
        <span className="pie-marca">Aeropuerto</span> · SQL avanzado · Alejandro Carmona Rodero
      </span>
      <span className="pie-enlaces">
        <a href={REPO_GITHUB} target="_blank" rel="noreferrer">
          GitHub
        </a>
        <a href={LINKEDIN} target="_blank" rel="noreferrer">
          LinkedIn
        </a>
      </span>
    </footer>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const enPresentacion = pathname === '/';
  return (
    <ProveedorToasts>
      <JetDefs />
      <a className="saltar" href="#contenido">
        Saltar al contenido
      </a>
      <Sky />
      <div className={enPresentacion ? 'app presentacion' : 'app'}>
        {!enPresentacion && <NavLateral />}
        <div className="principal">
          <header className="barra">
            {enPresentacion ? (
              <>
                <MarcaBarra />
                <NavBarra />
              </>
            ) : (
              <Migas />
            )}
            <div className="barra-derecha">
              <span className="chip utc" title="Todas las fechas y horas de la base de datos están en UTC">
                Horas en UTC
              </span>
              <EstadoConexion />
              <BotonTema />
            </div>
          </header>
          <main className="contenido" id="contenido" tabIndex={-1}>
            {/* la clave reinicia la entrada escalonada al cambiar de tramo */}
            <div key={claveTramo(pathname)} className="entrada">
              <Outlet />
            </div>
          </main>
          <Pie />
        </div>
        <NavMovil />
      </div>
    </ProveedorToasts>
  );
}
