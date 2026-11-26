import type { ReactNode } from 'react';

/** Etiqueta monoespaciada (técnicas SQL: RANK, LAG, NTILE…). */
export function Tag({ children }: { children: ReactNode }) {
  return <span className="tag">{children}</span>;
}
