/** Lista de pasos dibujada como ruta de vuelo (puntos unidos por línea discontinua). */
export function RutaEscalas({ pasos, etiqueta }: { pasos: string[]; etiqueta: string }) {
  return (
    <ol className="ruta-escalas" aria-label={etiqueta}>
      {pasos.map((p, i) => (
        <li key={p}>
          <span className="ruta-escalas-n" aria-hidden="true">
            {i + 1}
          </span>
          <code>{p}</code>
        </li>
      ))}
    </ol>
  );
}
