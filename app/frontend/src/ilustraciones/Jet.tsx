/**
 * Avión de perfil (propio, el mismo de la presentación). Se define una sola vez como
 * <symbol id="jet"> y se reutiliza con <use>. Colores por variables CSS en un ancestro:
 * --tail (cola) y --stripe (franja). Puramente decorativo: aria-hidden.
 */
export function JetDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="jetCuerpo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".6" stopColor="#f1f6fb" />
          <stop offset="1" stopColor="#c7d5e6" />
        </linearGradient>
        <linearGradient id="jetAla" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#bccbde" />
        </linearGradient>
        <clipPath id="jetRecorte">
          <path d="M64 58 H356 C402 58 436 70 450 84 C436 98 402 106 356 106 H72 C52 106 38 98 30 90 L30 68 C40 62 52 58 64 58 Z" />
        </clipPath>
        <symbol id="jet" viewBox="0 0 460 150" overflow="visible">
          <path d="M196 80 L270 44 L296 44 L264 84 Z" fill="#aebfd4" />
          <path d="M72 80 L40 60 L66 60 L108 78 Z" fill="#aebfd4" />
          <path d="M44 66 L20 6 L60 6 L124 62 Z" fill="var(--tail,#d9481a)" />
          <path d="M30 24 L44 66 L124 62 L110 52 Z" fill="#000" opacity=".06" />
          <path
            d="M64 58 H356 C402 58 436 70 450 84 C436 98 402 106 356 106 H72 C52 106 38 98 30 90 L30 68 C40 62 52 58 64 58 Z"
            fill="url(#jetCuerpo)"
          />
          <g clipPath="url(#jetRecorte)">
            <rect x="0" y="91" width="460" height="7" fill="var(--stripe,#0d2a4a)" />
            <line x1="104" y1="76" x2="344" y2="76" stroke="#6d9bd0" strokeWidth="8" strokeDasharray="6 8" strokeLinecap="round" />
            <path d="M398 66 Q424 68 440 79 L402 79 Z" fill="#3e6fa6" />
          </g>
          <path d="M72 92 L38 114 L68 114 L122 96 Z" fill="#dce6f2" />
          <path d="M304 98 L218 98 L152 142 L194 142 Z" fill="url(#jetAla)" stroke="#aebfd4" strokeWidth=".8" />
          <rect x="226" y="108" width="14" height="10" fill="#c3d1e2" />
          <rect x="198" y="114" width="66" height="24" rx="12" fill="#e4ecf5" stroke="#aebfd4" strokeWidth=".8" />
          <ellipse cx="260" cy="126" rx="5" ry="10.5" fill="#7f98b6" />
        </symbol>
      </defs>
    </svg>
  );
}

/** Un avión (usa el <symbol id="jet">; requiere <JetDefs/> montado). */
export function Jet({ className, sombra = true }: { className?: string; sombra?: boolean }) {
  return (
    <svg
      className={[sombra ? 'sombra-avion' : '', className ?? ''].join(' ').trim() || undefined}
      viewBox="0 0 460 150"
      aria-hidden="true"
      focusable="false"
    >
      <use href="#jet" width="460" height="150" />
    </svg>
  );
}

/** HTML del avión con estelas, para los aviones que se crean fuera de React (fly-bys). */
export const HTML_AVION =
  '<div class="avion-cuerpo"><div class="estela"></div><div class="estela e2"></div>' +
  '<svg class="sombra-avion" viewBox="0 0 460 150" aria-hidden="true" focusable="false"><use href="#jet" width="460" height="150"/></svg></div>';
