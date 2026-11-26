import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../lib/cx';

export type VarianteBoton = 'normal' | 'primario' | 'confirmar' | 'peligro' | 'fantasma';

/**
 * Botón del sistema. Hover elevado, pulsación con escala .97 y foco con anillo azul.
 * `confirmar` es el naranja (acciones que escriben de verdad).
 */
export function Button({
  variante = 'normal',
  peque,
  className,
  type = 'button',
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: VarianteBoton; peque?: boolean }) {
  return (
    <button
      type={type}
      className={cx('boton', variante !== 'normal' && variante, peque && 'peque', className)}
      {...resto}
    />
  );
}
