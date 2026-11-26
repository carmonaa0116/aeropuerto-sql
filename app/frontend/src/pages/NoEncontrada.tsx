import { Link, useLocation } from 'react-router-dom';
import { PageTitle } from '../ui/PageTitle';
import { GlassCard } from '../ui/GlassCard';

/** 404. (La ilustración del avión perdido entre nubes llega en la fase 6 del rediseño.) */
export function NoEncontrada() {
  const { pathname } = useLocation();
  return (
    <section className="pagina-404">
      <PageTitle
        kicker="404 · Fuera de ruta"
        titulo={
          <>
            Esta ruta <em>no existe</em>
          </>
        }
        lead={
          <>
            No hay ninguna página en <code>{pathname}</code>.
          </>
        }
      />
      <GlassCard className="tarjeta">
        <p style={{ marginTop: 0 }}>Vuelve al inicio o elige una sección en el menú.</p>
        <Link to="/" className="boton primario">
          Volver a inicio
        </Link>
      </GlassCard>
    </section>
  );
}
