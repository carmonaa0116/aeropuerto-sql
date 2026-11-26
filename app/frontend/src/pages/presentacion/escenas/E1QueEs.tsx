import { E1 } from '../contenido';
import { Escena } from '../Escena';
import { Detalle } from '../Detalle';
import { useCifras } from '../vivo';
import { Stat } from '../../../ui/Stat';
import { PanelSalidas } from '../PanelSalidas';

/** E1 · Qué es: una frase, cinco contadores en vivo que cuentan al aparecer y el panel de salidas. */
export function E1QueEs() {
  const c = useCifras().data;
  const valor = (campo: string, respaldo: number) => {
    if (!c) return respaldo;
    if (campo === 'estructura.tablas') return c.estructura.tablas;
    if (campo === 'totalFilas') return c.totalFilas;
    const m = campo.match(/^tablas\[(\w+)\]\.filas$/);
    const v = m ? c.tablas.find((t) => t.tabla === m[1])?.filas : undefined;
    return typeof v === 'number' ? v : respaldo;
  };
  return (
    <Escena id={E1.id} kicker={E1.kicker} titular={E1.titular} lead={E1.lead}>
      <div className="e1-cifras">
        {E1.cifras.map((x, i) => (
          <div key={x.etiqueta} className="aparece" style={{ ['--i' as string]: 3 + i }}>
            <Stat valor={x.vivo ? valor(x.vivo.campo, x.vivo.respaldo) : x.valor} etiqueta={x.etiqueta} acento={i === 2} />
          </div>
        ))}
      </div>
      <ul className="e1-chips aparece" style={{ ['--i' as string]: 8 }} aria-label="Lo que demuestra">
        {E1.chips.map((t) => (
          <li key={t} className="chip">
            {t}
          </li>
        ))}
      </ul>
      <PanelSalidas />
      {E1.detalle && <Detalle titulo={E1.detalle.titulo} bloques={E1.detalle.bloques} />}
    </Escena>
  );
}
