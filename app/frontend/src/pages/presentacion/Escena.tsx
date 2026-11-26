import type { ReactNode } from 'react';
import type { Titular } from './contenido';
import { cx } from '../../lib/cx';

/** Titular con su parte en cursiva (Instrument Serif). */
export function TextoTitular({ t }: { t: Titular }) {
  return (
    <>
      {t.antes}
      <em>{t.cursiva}</em>
      {t.despues}
    </>
  );
}

/**
 * Una escena = un <section> con ancla, un <h2> y su contenido.
 * La cabecera (kicker + titular + entradilla) entra al aparecer en pantalla.
 */
export function Escena({
  id,
  kicker,
  titular,
  lead,
  className,
  cabecera = true,
  children,
}: {
  id: string;
  kicker: string;
  titular: Titular;
  lead?: string;
  className?: string;
  cabecera?: boolean;
  children: ReactNode;
}) {
  const idTitulo = `t-${id}`;
  return (
    <section id={id} className={cx('escena', `escena-${id}`, className)} aria-labelledby={idTitulo}>
      {cabecera ? (
        <div className="escena-dentro">
          <Cabecera idTitulo={idTitulo} kicker={kicker} titular={titular} lead={lead} />
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

export function Cabecera({ idTitulo, kicker, titular, lead }: { idTitulo: string; kicker: string; titular: Titular; lead?: string }) {
  return (
    <header className="escena-cabecera">
      <span className="kicker capsula aparece">{kicker}</span>
      <h2 id={idTitulo} className="escena-titulo aparece" style={{ ['--i' as string]: 1 }}>
        <TextoTitular t={titular} />
      </h2>
      {lead && (
        <p className="escena-lead aparece" style={{ ['--i' as string]: 2 }}>
          {lead}
        </p>
      )}
    </header>
  );
}
