import { DESCARGA_BD } from './contenido';
import { cx } from '../../lib/cx';

/** Botón de descarga de la base de datos completa (hero y "Entrar en la app"). La URL vive en contenido.ts. */
export function BotonDescarga({ className }: { className?: string }) {
  return (
    <a href={DESCARGA_BD.url} className={cx('boton primario boton-descarga', className)} title={DESCARGA_BD.detalle} download={DESCARGA_BD.archivo}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {DESCARGA_BD.texto}
    </a>
  );
}
