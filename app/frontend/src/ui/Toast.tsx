import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx } from '../lib/cx';

type TonoToast = 'info' | 'ok' | 'error';
interface ToastItem {
  id: number;
  texto: ReactNode;
  tono: TonoToast;
}

const Ctx = createContext<((texto: ReactNode, tono?: TonoToast) => void) | null>(null);

/** Avisos de cristal que entran desde arriba y se van solos (4,5 s). */
export function ProveedorToasts({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<ToastItem[]>([]);
  const sig = useRef(1);
  const quitar = useCallback((id: number) => setLista((l) => l.filter((t) => t.id !== id)), []);
  const avisar = useCallback(
    (texto: ReactNode, tono: TonoToast = 'info') => {
      const id = sig.current++;
      setLista((l) => [...l.slice(-3), { id, texto, tono }]);
      window.setTimeout(() => quitar(id), 4500);
    },
    [quitar],
  );
  const valor = useMemo(() => avisar, [avisar]);
  return (
    <Ctx.Provider value={valor}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {lista.map((t) => (
          <div key={t.id} className={cx('toast', t.tono)}>
            <span>{t.texto}</span>
            <button className="toast-cerrar" onClick={() => quitar(t.id)} aria-label="Cerrar aviso">
              ×
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast fuera de ProveedorToasts');
  return c;
}
