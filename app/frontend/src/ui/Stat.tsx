import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import { useContador, useInView } from '../lib/movimiento';

/** Cifra grande en serif con contador animado (formato es-ES) al entrar en pantalla. */
export function Stat({
  valor,
  etiqueta,
  decimales = 0,
  sufijo = '',
  detalle,
  acento,
  animar = true,
}: {
  valor: number;
  etiqueta: ReactNode;
  decimales?: number;
  sufijo?: string;
  detalle?: ReactNode;
  acento?: boolean;
  animar?: boolean;
}) {
  const { ref, visto } = useInView<HTMLDivElement>();
  const v = useContador(valor, animar && visto);
  const texto = v.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }) + sufijo;
  const final = valor.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }) + sufijo;
  return (
    <div ref={ref} className={cx('stat cristal', acento && 'acento')}>
      {/* el lector de pantalla recibe la cifra final, no la animación */}
      <b aria-hidden="true">{animar ? texto : final}</b>
      <span className="sr-only">{final}</span>
      <span className="stat-etq">{etiqueta}</span>
      {detalle && <span className="stat-det">{detalle}</span>}
    </div>
  );
}
