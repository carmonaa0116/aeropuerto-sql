import type { ReactNode } from 'react';
import { cx } from '../lib/cx';

/** Antetítulo en naranja, mayúsculas espaciadas. `capsula`: sobre cristal, para ir encima del cielo. */
export function Kicker({ children, capsula, className }: { children: ReactNode; capsula?: boolean; className?: string }) {
  return <span className={cx('kicker', capsula && 'capsula', className)}>{children}</span>;
}
