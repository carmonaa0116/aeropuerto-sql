import { useId, useState, type ReactNode } from 'react';
import type { BloqueDetalle } from './contenido';

/**
 * "Ver detalle": la segunda capa de cada escena (explicación técnica, tablas).
 * En directo se queda cerrada; quien lee la presentación solo, la abre.
 */
export function Detalle({ titulo, bloques, children }: { titulo: string; bloques: BloqueDetalle[]; children?: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  return (
    <div className="detalle">
      <button type="button" className="boton detalle-boton" aria-expanded={abierto} aria-controls={id} onClick={() => setAbierto((v) => !v)}>
        <span className="detalle-mas" aria-hidden="true" />
        {abierto ? 'Ocultar detalle' : 'Ver detalle'}
        <span className="detalle-tit">· {titulo}</span>
      </button>
      <div id={id} className="detalle-panel cristal denso" hidden={!abierto}>
        {bloques.map((b, i) => (
          <BloqueDet key={i} b={b} />
        ))}
        {children}
      </div>
    </div>
  );
}

function BloqueDet({ b }: { b: BloqueDetalle }) {
  if (b.tipo === 'texto') return <p>{b.texto}</p>;
  if (b.tipo === 'lista')
    return (
      <>
        {b.titulo && <h3>{b.titulo}</h3>}
        <ul>
          {b.items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </>
    );
  return (
    <figure className="detalle-tabla">
      {b.titulo && <h3>{b.titulo}</h3>}
      <div className="tabla-envoltura">
        <table className="datos">
          <thead>
            <tr>
              {b.cabecera.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.filas.map((f, i) => (
              <tr key={i}>
                {f.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption>Fuente: {b.fuente}</figcaption>
    </figure>
  );
}
