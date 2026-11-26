import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface Pestana {
  id: string;
  etiqueta: string;
}

/** Pestañas accesibles (role=tablist, flechas izquierda/derecha) con indicador deslizante. */
export function Pestanas({
  pestanas,
  activa,
  onCambio,
  children,
}: {
  pestanas: Pestana[];
  activa: string;
  onCambio: (id: string) => void;
  children: ReactNode;
}) {
  const base = useId();
  const lista = useRef<HTMLDivElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);

  // El indicador se mide sobre el botón activo y se recoloca si cambia el tamaño
  useLayoutEffect(() => {
    const medir = () => {
      const i = pestanas.findIndex((p) => p.id === activa);
      const b = refs.current[i];
      if (b) setInd({ x: b.offsetLeft, w: b.offsetWidth });
    };
    medir();
    const el = lista.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activa, pestanas]);

  const tecla = (e: KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + pestanas.length) % pestanas.length;
    onCambio(pestanas[j].id);
    refs.current[j]?.focus();
  };

  return (
    <div>
      <div className="pestanas" role="tablist" ref={lista}>
        {ind && (
          <span
            className="pestanas-indicador"
            aria-hidden="true"
            style={{ transform: `translateX(${ind.x}px)`, width: ind.w }}
          />
        )}
        {pestanas.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            id={`${base}-t-${p.id}`}
            aria-selected={p.id === activa}
            aria-controls={`${base}-p`}
            tabIndex={p.id === activa ? 0 : -1}
            onClick={() => onCambio(p.id)}
            onKeyDown={(e) => tecla(e, i)}
          >
            {p.etiqueta}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-p`} aria-labelledby={`${base}-t-${activa}`}>
        {children}
      </div>
    </div>
  );
}
