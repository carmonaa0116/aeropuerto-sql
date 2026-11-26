import { useTema, type Preferencia } from '../lib/tema';

const ORDEN: Preferencia[] = ['sistema', 'claro', 'oscuro'];
const NOMBRE: Record<Preferencia, string> = { sistema: 'Sistema', claro: 'Claro', oscuro: 'Oscuro' };

/** Conmutador de tema: Sistema → Claro → Oscuro, con sol, luna y "auto" animados. */
export function BotonTema() {
  const { preferencia, cambiar } = useTema();
  const siguiente = ORDEN[(ORDEN.indexOf(preferencia) + 1) % ORDEN.length];
  return (
    <button
      type="button"
      className="boton-tema"
      data-tema={preferencia}
      onClick={() => cambiar(siguiente)}
      aria-label={`Tema: ${NOMBRE[preferencia]}. Cambiar a ${NOMBRE[siguiente]}`}
      title={`Tema: ${NOMBRE[preferencia]} (pulsa para ${NOMBRE[siguiente].toLowerCase()})`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {/* sol */}
        <g className="ico-sol">
          <circle cx="12" cy="12" r="4.2" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
          </g>
        </g>
        {/* luna */}
        <path className="ico-luna" d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1Z" fill="currentColor" />
        {/* automático: medio sol, media luna */}
        <g className="ico-auto">
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 4.5a7.5 7.5 0 0 1 0 15Z" fill="currentColor" />
        </g>
      </svg>
      <span className="boton-tema-txt">{NOMBRE[preferencia]}</span>
    </button>
  );
}
