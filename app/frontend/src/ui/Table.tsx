import type { ReactNode } from 'react';
import { cx } from '../lib/cx';

/** Tabla de datos sobre fondo casi opaco y SIN blur (rendimiento y lectura). */
export function Table({
  children,
  etiqueta,
  className,
}: {
  children: ReactNode;
  etiqueta?: string;
  className?: string;
}) {
  return (
    <div className={cx('tabla-envoltura', className)} role="region" aria-label={etiqueta} tabIndex={etiqueta ? 0 : undefined}>
      <table className="datos">{children}</table>
    </div>
  );
}
