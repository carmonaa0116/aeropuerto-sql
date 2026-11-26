import type { HTMLAttributes } from 'react';
import { cx } from '../lib/cx';

/**
 * Tarjeta de cristal sobre el cielo. `densa`: casi opaca y sin backdrop-filter
 * (tablas grandes, gráficas, SQL): el fondo nunca compite con los datos.
 */
export function GlassCard({ densa, className, ...resto }: HTMLAttributes<HTMLDivElement> & { densa?: boolean }) {
  return <div className={cx('cristal', densa && 'denso', className)} {...resto} />;
}
