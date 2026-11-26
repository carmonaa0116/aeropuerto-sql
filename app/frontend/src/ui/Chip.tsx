import type { HTMLAttributes } from 'react';
import { cx } from '../lib/cx';

/** Píldora informativa. `tono`: ok / err (con punto de color) o utc (en negrita). */
export function Chip({ tono, className, ...resto }: HTMLAttributes<HTMLSpanElement> & { tono?: 'ok' | 'err' | 'utc' }) {
  return <span className={cx('chip', tono, className)} {...resto} />;
}
