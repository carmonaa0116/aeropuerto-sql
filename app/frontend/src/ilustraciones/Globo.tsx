/** Globo terráqueo esquemático con arcos de rutas que se dibujan al aparecer (decorativo). */
export function Globo({ className }: { className?: string }) {
  return (
    <svg className={['globo', className].filter(Boolean).join(' ')} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
      <circle cx="120" cy="120" r="96" className="globo-esfera" />
      <ellipse cx="120" cy="120" rx="40" ry="96" className="globo-linea" />
      <ellipse cx="120" cy="120" rx="76" ry="96" className="globo-linea" />
      <line x1="120" y1="24" x2="120" y2="216" className="globo-linea" />
      <ellipse cx="120" cy="120" rx="96" ry="34" className="globo-linea" />
      <ellipse cx="120" cy="82" rx="84" ry="22" className="globo-linea fina" />
      <ellipse cx="120" cy="158" rx="84" ry="22" className="globo-linea fina" />
      <path d="M62 104 Q 110 40 168 92" className="globo-arco" pathLength={1} />
      <path d="M78 156 Q 120 112 178 146" className="globo-arco a2" pathLength={1} />
      <path d="M96 70 Q 150 120 104 178" className="globo-arco a3" pathLength={1} />
      {[
        [62, 104],
        [168, 92],
        [78, 156],
        [178, 146],
        [96, 70],
        [104, 178],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4.5" className="globo-punto" />
      ))}
    </svg>
  );
}
