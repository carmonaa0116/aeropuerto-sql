import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Presentacion } from './pages/presentacion/Presentacion';
import { Readme } from './pages/Readme';
import { ConsultasIndice } from './pages/ConsultasIndice';
import { ConsultaPagina } from './pages/ConsultaPagina';
import { Calidad } from './pages/Calidad';
import { Rendimiento } from './pages/Rendimiento';
import { Triggers } from './pages/Triggers';
import { Explorador } from './pages/Explorador';
import { Crud } from './pages/Crud';
import { Asistente } from './pages/Asistente';
import { NoEncontrada } from './pages/NoEncontrada';
import { Cargando } from './components/Estado';

// El diagrama ER (React Flow + dagre) se carga solo al entrar en la página
const Modelo = lazy(() => import('./pages/Modelo'));

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Presentacion />} />
        <Route path="readme" element={<Readme />} />
        <Route path="consultas" element={<ConsultasIndice />} />
        <Route path="consultas/:id" element={<ConsultaPagina />} />
        <Route path="calidad" element={<Calidad />} />
        <Route path="rendimiento" element={<Rendimiento />} />
        <Route path="triggers" element={<Triggers />} />
        <Route path="explorador" element={<Explorador />} />
        <Route path="explorador/:tabla" element={<Explorador />} />
        <Route path="crud" element={<Crud />} />
        <Route path="asistente" element={<Asistente />} />
        <Route
          path="modelo"
          element={
            <Suspense fallback={<Cargando />}>
              <Modelo />
            </Suspense>
          }
        />
        <Route path="*" element={<NoEncontrada />} />
      </Route>
    </Routes>
  );
}
