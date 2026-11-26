import type { ReactNode } from 'react';
import { Kicker } from './Kicker';

/**
 * Cabecera de página: kicker + título serif (la parte en <em> sale en cursiva azul) + entradilla.
 * Ejemplo: <PageTitle kicker="02 · Consultas" titulo={<>Diez consultas <em>que cuentan algo</em></>} />
 */
export function PageTitle({
  kicker,
  titulo,
  lead,
  children,
}: {
  kicker?: ReactNode;
  titulo: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="titulo-pagina">
      {kicker && <Kicker capsula>{kicker}</Kicker>}
      <h1>{titulo}</h1>
      {lead && <p className="lead">{lead}</p>}
      {children}
    </header>
  );
}
