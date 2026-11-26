import type { ReactNode } from 'react';

/** Estado vacío: una nube vacía y el mensaje. */
export function EmptyState({ titulo, children }: { titulo?: ReactNode; children?: ReactNode }) {
  return (
    <div className="vacio">
      <svg className="vacio-nube" viewBox="0 0 160 90" aria-hidden="true" focusable="false">
        <path
          d="M36 74 h92 a22 22 0 0 0 2-43.9 A30 30 0 0 0 76 22 a24 24 0 0 0-40.6 13.6 A19.5 19.5 0 0 0 36 74 Z"
          fill="var(--cristal-denso)"
          stroke="var(--linea-discontinua)"
          strokeWidth="2"
          strokeDasharray="5 6"
          strokeLinejoin="round"
        />
        <circle cx="70" cy="52" r="2.6" fill="var(--text-muted)" />
        <circle cx="94" cy="52" r="2.6" fill="var(--text-muted)" />
        <path d="M74 63 q8-5 16 0" stroke="var(--text-muted)" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
      {titulo && <strong>{titulo}</strong>}
      {children && <div className="texto-2">{children}</div>}
    </div>
  );
}
