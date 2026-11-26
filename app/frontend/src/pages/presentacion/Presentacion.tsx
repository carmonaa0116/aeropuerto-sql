import { lazy, Suspense, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Hero } from './Hero';
import { REPO_GITHUB } from '../../components/Markdown';
import { useAparecer } from './efectos';
import { E1QueEs } from './escenas/E1QueEs';
import { E2Fases } from './escenas/E2Fases';
import { E3Datos } from './escenas/E3Datos';
import { E4Limpieza } from './escenas/E4Limpieza';
import { BotonDescarga } from './BotonDescarga';

// 02 · Modelo ER: React Flow + dagre se descargan solo cuando hace falta (mismo trozo que /modelo)
const E5Modelo = lazy(() => import('./escenas/E5Modelo'));
// 06 · Las consultas: d3-geo y el contorno de EE. UU. solo cuando hacen falta
const E7Consultas = lazy(() => import('./escenas/E7Consultas'));

const LINKEDIN = 'https://www.linkedin.com/in/alejandro-carmona-rodero-03b204321';

// Accesos a toda la app (rutas reales del router)
const ACCESOS = [
  { a: '/consultas', t: 'Consultas Q01–Q10', d: 'Gráfica, tabla, tiempo y el SQL exacto de cada una' },
  { a: '/modelo', t: 'Modelo ER', d: 'Diagrama en vivo desde INFORMATION_SCHEMA' },
  { a: '/triggers', t: 'Triggers en vivo', d: 'Cada regla rechaza un caso real, con ROLLBACK' },
  { a: '/rendimiento', t: 'Rendimiento e índices', d: 'EXPLAIN ANALYZE antes y después' },
  { a: '/calidad', t: 'Calidad de datos', d: 'Resultados de verificar_aeropuerto.sql' },
  { a: '/explorador', t: 'Explorador de tablas', d: 'Las 21 tablas con filtros y orden' },
  { a: '/crud', t: 'CRUD', d: 'Vuelos, empleados, pasajeros y aeronaves' },
  { a: '/asistente', t: 'Asistente de vuelos', d: 'Crear un vuelo paso a paso con SQL' },
  { a: '/readme', t: 'README', d: 'El texto completo del repositorio' },
];

/**
 * Página de inicio = la presentación del proyecto, narrada con el scroll.
 * Todo el texto sale de contenido.ts. Orden: hero, 01 El proyecto, 02 Modelo ER, 03 Los datos,
 * 04 Cómo se hizo, 05 La limpieza, 06 Las consultas (mapa) y "Entrar en la app" (accesos + descarga de la base de datos).
 */
export function Presentacion() {
  const raiz = useRef<HTMLElement>(null);
  useAparecer(raiz);
  return (
    <article className="presentacion" ref={raiz}>
      <Hero />
      <E1QueEs />
      <Suspense fallback={<section className="escena escena-modelo" id="modelo" aria-label="Modelo ER (cargando)" style={{ minHeight: '100vh' }} />}>
        <E5Modelo />
      </Suspense>
      <E3Datos />
      <E2Fases />
      <E4Limpieza />
      <Suspense fallback={<section className="escena escena-consultas" id="consultas" aria-label="Las consultas (cargando)" style={{ minHeight: '100vh' }} />}>
        <E7Consultas />
      </Suspense>
      <section className="escena escena-accesos" id="app" aria-labelledby="t-accesos">
        <div className="escena-dentro">
          <span className="kicker capsula">Entrar en la app</span>
          <h2 id="t-accesos" className="escena-titulo">
            Todo el proyecto, <em>en vivo</em>
          </h2>
          <ul className="accesos">
            {ACCESOS.map((x) => (
              <li key={x.a}>
                <Link to={x.a} className="acceso cristal">
                  <strong>{x.t}</strong>
                  <span>{x.d}</span>
                  <span className="acceso-flecha" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="accesos-externos">
            <BotonDescarga />
            <a href={REPO_GITHUB} target="_blank" rel="noreferrer" className="boton">
              GitHub
            </a>
            <a href={LINKEDIN} target="_blank" rel="noreferrer" className="boton">
              LinkedIn
            </a>
          </p>
        </div>
      </section>
    </article>
  );
}
