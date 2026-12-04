import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enviarJson, getJson, postJson } from '../api/cliente';
import type {
  AeronaveLibre,
  CandidatoTripulacion,
  CatalogoAsistente,
  ConsultaVista,
  Funcion,
  ModoEscritura,
  PasoSql,
  RespuestaAeronaves,
  RespuestaCreados,
  RespuestaRecursos,
  RespuestaRuta,
  RespuestaTripulacion,
  ResultadoBorrarCreados,
  ResultadoCrearVuelo,
  ResultadoGenerar,
} from '../api/tipos';
import { CalloutError, SelectorModo } from '../components/DialogoCrud';
import { Cargando, MensajeError } from '../components/Estado';
import { FkBuscador } from '../components/FkBuscador';
import { Insignia } from '../components/Insignia';
import { SqlBloque } from '../components/SqlBloque';
import { duracion, fechaHora, ms, num } from '../lib/formato';
import { rutaExplorador } from './Explorador';

// ------------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------------
const NOMBRE_FUNCION: Record<Funcion, string> = { comandante: 'Comandante', copiloto: 'Copiloto', jefe_cabina: 'Jefe de cabina', tcp: 'TCP' };
const FUNCIONES_ROL: Record<string, Funcion[]> = { piloto: ['comandante'], copiloto: ['copiloto'], tcp: ['jefe_cabina', 'tcp'] };
const NOMBRE_ROL: Record<string, string> = { piloto: 'Pilotos', copiloto: 'Copilotos', tcp: 'Tripulantes de cabina (TCP)' };

/** "2026-01-15T14:00" (input) <-> "2026-01-15 14:00:00" (API) */
const aApi = (v: string) => (v ? `${v.replace('T', ' ')}${v.length === 16 ? ':00' : ''}` : '');
const aInput = (v: string) => v.slice(0, 16).replace(' ', 'T');

const textoPaso = (p: PasoSql) =>
  `${p.sql};  -- ${p.ms} ms${p.errno ? `, error ${p.errno}` : p.filas !== undefined ? `, ${p.filas} ${p.filas === 1 ? 'fila' : 'filas'}` : ''}`;

/** "Ver SQL" de un paso: cada consulta con ? y con valores, su tiempo y sus filas */
function VerSql({ consultas, abierto = false, usuario = 'app_ro' }: { consultas: ConsultaVista[]; abierto?: boolean; usuario?: string }) {
  const total = consultas.reduce((s, c) => s + c.ms, 0);
  return (
    <details className="asis-sql" open={abierto}>
      <summary>
        Ver SQL ({consultas.length} {consultas.length === 1 ? 'consulta' : 'consultas'}, {ms(total)}, usuario {usuario})
      </summary>
      {consultas.map((c, i) => (
        <SqlBloque
          key={i}
          titulo={
            <>
              {c.titulo} · {ms(c.ms)} · {num(c.filas, 0)} {c.filas === 1 ? 'fila' : 'filas'}
            </>
          }
          variantes={[
            { id: 'param', etiqueta: 'Con ?', sql: c.texto },
            { id: 'valores', etiqueta: 'Con valores', sql: c.conValores },
          ]}
        />
      ))}
    </details>
  );
}

function Transaccion({ pasos, titulo = 'Transacción completa (usuario app_rw)' }: { pasos: PasoSql[]; titulo?: string }) {
  return (
    <details className="asis-sql">
      <summary>
        {titulo}: {pasos.length} sentencias
      </summary>
      <SqlBloque variantes={[{ id: 'tx', etiqueta: 'En orden', sql: pasos.map(textoPaso).join('\n') }]} />
    </details>
  );
}

function Paso({ n, titulo, estado, children }: { n: number; titulo: ReactNode; estado: 'pendiente' | 'activo' | 'hecho'; children: ReactNode }) {
  return (
    <section className={`tarjeta asis-paso ${estado}`} aria-labelledby={`paso-${n}`}>
      <h2 id={`paso-${n}`}>
        <span className="asis-num" aria-hidden="true">
          {estado === 'hecho' ? '✓' : n}
        </span>
        <span>
          <span className="sr-only">Paso {n}: </span>
          {titulo}
        </span>
      </h2>
      {children}
    </section>
  );
}

function Copiable({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="sql-caja">
      <div className="sql-barra">
        <span className="muted" style={{ fontSize: '.8rem' }}>
          PowerShell
        </span>
        <button
          className="boton peque"
          aria-live="polite"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(texto);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 1500);
            } catch {
              /* portapapeles no disponible */
            }
          }}
        >
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre className="sql" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
        <code>{texto}</code>
      </pre>
    </div>
  );
}

// ------------------------------------------------------------------
// Asistente paso a paso
// ------------------------------------------------------------------
type Seleccion = Map<number, Funcion>;

function seleccionInicial(t: RespuestaTripulacion): Seleccion {
  const s: Seleccion = new Map();
  const de = (rol: string) => t.candidatos.filter((c) => c.rol === rol);
  const piloto = de('piloto')[0];
  const copiloto = de('copiloto')[0];
  if (piloto) s.set(piloto.id_empleado, 'comandante');
  if (copiloto) s.set(copiloto.id_empleado, 'copiloto');
  de('tcp')
    .slice(0, t.necesarios.tcp)
    .forEach((c, k) => s.set(c.id_empleado, k === 0 ? 'jefe_cabina' : 'tcp'));
  return s;
}

function AsistentePasos({ catalogo, alEscribir, alCambiarRuta }: { catalogo: CatalogoAsistente; alEscribir: () => void; alCambiarRuta: (id: string, salida: string, aerolineas: RespuestaRuta | null) => void }) {
  const [idRuta, setIdRuta] = useState('');
  const [salida, setSalida] = useState('2026-01-08T14:00');
  const [llegada, setLlegada] = useState('');
  const [aerolinea, setAerolinea] = useState<number | null>(null);
  const [aeronave, setAeronave] = useState<number | null>(null);
  const [puerta, setPuerta] = useState<number | null>(null);
  const [pista, setPista] = useState<number | null>(null);
  const [seleccion, setSeleccion] = useState<Seleccion>(new Map());
  const [modo, setModo] = useState<ModoEscritura>('simular');

  const p1 = useMutation({
    mutationFn: () =>
      postJson<RespuestaRuta>('/api/asistente/ruta', undefined, {
        id_ruta: Number(idRuta),
        salida_prevista: aApi(salida),
        ...(llegada ? { llegada_prevista: aApi(llegada) } : {}),
      }),
  });
  const r1 = p1.data;
  const horas = r1 ? { id_ruta: r1.ruta.id_ruta, salida_prevista: r1.salida_prevista, llegada_prevista: r1.llegada_prevista } : null;

  const p2 = useMutation({ mutationFn: (id: number) => postJson<RespuestaAeronaves>('/api/asistente/aeronaves', undefined, { ...horas, id_aerolinea: id }) });
  const p3 = useMutation({ mutationFn: () => postJson<RespuestaRecursos>('/api/asistente/recursos', undefined, horas) });
  const p4 = useMutation({ mutationFn: (id: number) => postJson<RespuestaTripulacion>('/api/asistente/tripulacion', undefined, { ...horas, id_aeronave: id }) });
  const p5 = useMutation({
    mutationFn: () =>
      postJson<ResultadoCrearVuelo>('/api/asistente/crear', undefined, {
        ...horas,
        id_aeronave: aeronave,
        id_puerta: puerta,
        id_pista: pista,
        tripulacion: [...seleccion].map(([id_empleado, funcion]) => ({ id_empleado, funcion })),
        modo,
      }),
    onSuccess: (r) => {
      if (r.final === 'COMMIT') alEscribir();
    },
  });

  // Al cambiar algo de un paso, lo que dependía de él deja de valer
  const desde = (paso: number) => {
    if (paso <= 1) p1.reset();
    if (paso <= 2) {
      p2.reset();
      setAeronave(null);
    }
    if (paso <= 3) {
      p3.reset();
      setPuerta(null);
      setPista(null);
    }
    if (paso <= 4) {
      p4.reset();
      setSeleccion(new Map());
    }
    p5.reset();
  };

  // Paso 1 hecho: aerolínea propuesta (la que más vuela la ruta) y búsqueda de aeronaves
  useEffect(() => {
    if (!r1) return;
    const primera = r1.aerolineas[0]?.id_aerolinea ?? null;
    setAerolinea(primera);
    if (primera !== null) p2.mutate(primera);
    p3.mutate();
    alCambiarRuta(String(r1.ruta.id_ruta), aInput(r1.salida_prevista), r1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r1]);

  // Paso 2 hecho: primera aeronave propuesta y su tripulación
  useEffect(() => {
    const primera = p2.data?.aeronaves[0]?.id_aeronave ?? null;
    setAeronave(primera);
    if (primera !== null) p4.mutate(primera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p2.data]);

  useEffect(() => {
    if (!p3.data) return;
    setPuerta(p3.data.puertas.find((x) => !x.ocupada_por)?.id_puerta ?? null);
    setPista(p3.data.pistas.find((x) => !x.ocupada_por)?.id_pista ?? null);
  }, [p3.data]);

  useEffect(() => {
    if (p4.data) setSeleccion(seleccionInicial(p4.data));
  }, [p4.data]);

  const elegirAeronave = (id: number) => {
    setAeronave(id);
    p4.reset();
    setSeleccion(new Map());
    p5.reset();
    p4.mutate(id);
  };

  const cuenta = (f: Funcion) => [...seleccion.values()].filter((x) => x === f).length;
  const nec = p4.data?.necesarios;
  const tripulacionOk = !!nec && cuenta('comandante') === 1 && cuenta('copiloto') === 1 && cuenta('jefe_cabina') === 1 && cuenta('tcp') >= nec.tcp - 1;
  const listo = !!horas && aeronave !== null && tripulacionOk;
  const r5 = p5.data;

  return (
    <div className="asis-pasos">
      {/* ---------------- Paso 1 ---------------- */}
      <Paso n={1} titulo="Ruta y horas previstas (UTC)" estado={r1 ? 'hecho' : 'activo'}>
        <form
          className="asis-form"
          onSubmit={(e) => {
            e.preventDefault();
            desde(1);
            p1.mutate();
          }}
        >
          <div className="crud-campo asis-ruta">
            <span className="crud-etiqueta">Ruta (origen → destino)</span>
            <FkBuscador
              tabla="vuelo"
              columna="id_ruta"
              valor={idRuta}
              onCambio={(v) => {
                setIdRuta(v);
                desde(1);
              }}
              etiquetaCampo="Ruta: escribe origen y destino (JFK LAX), el IATA de origen o el id de la ruta"
            />
            <span className="crud-ayuda muted">Escribe origen y destino (p. ej. <code>JFK LAX</code>) o solo el IATA de origen.</span>
          </div>
          <label className="crud-campo">
            <span className="crud-etiqueta">Salida prevista (UTC)</span>
            <input
              type="datetime-local"
              value={salida}
              min={aInput(catalogo.fechas.min)}
              max={aInput(catalogo.fechas.max)}
              required
              onChange={(e) => {
                setSalida(e.target.value);
                desde(1);
              }}
            />
          </label>
          <label className="crud-campo">
            <span className="crud-etiqueta">Llegada prevista (UTC)</span>
            <input
              type="datetime-local"
              value={llegada}
              onChange={(e) => {
                setLlegada(e.target.value);
                desde(1);
              }}
            />
            <span className="crud-ayuda muted">Vacía: salida + duración media de la ruta.</span>
          </label>
          <div className="asis-enviar">
            <button className="boton primario" type="submit" disabled={!/^\d+$/.test(idRuta) || !salida || p1.isPending}>
              {p1.isPending ? 'Buscando…' : 'Buscar recursos'}
            </button>
          </div>
        </form>
        <p className="nota-utc">
          Las horas se guardan en UTC, igual que los 355.006 vuelos del BTS (enero de 2026): las 14:00 UTC son las 9:00 en Nueva York. Para ver choques con vuelos
          reales, elige un día de enero de 2026.
        </p>
        {p1.isError && <MensajeError error={p1.error} />}
        {r1 && (
          <>
            <p>
              <strong>
                {r1.ruta.origen} → {r1.ruta.destino}
              </strong>{' '}
              ({r1.ruta.origen_ciudad} → {r1.ruta.destino_ciudad}), {num(r1.ruta.distancia_km, 0)} km.{' '}
              {r1.duracion.fuente === 'historial' ? (
                <>
                  Duración propuesta: <strong>{duracion(r1.duracion.minutos)}</strong>, la media de {num(r1.ruta.vuelos, 0)} vuelos de la ruta (entre{' '}
                  {duracion(r1.ruta.duracion_min)} y {duracion(r1.ruta.duracion_max)}).
                </>
              ) : (
                <>
                  La ruta no tiene vuelos: duración estimada <strong>{duracion(r1.duracion.minutos)}</strong> (distancia a 800 km/h + 30 min).
                </>
              )}{' '}
              Vuelo: <strong>{fechaHora(r1.salida_prevista)}</strong> → <strong>{fechaHora(r1.llegada_prevista)}</strong> UTC.
            </p>
            {!r1.aerolineas.length && (
              <p className="aviso">Ninguna aerolínea tiene tripulación de los tres roles y una aeronave operativa con {num(r1.ruta.distancia_km, 0)} km de autonomía.</p>
            )}
            <VerSql consultas={r1.consultas} />
          </>
        )}
      </Paso>

      {/* ---------------- Paso 2 ---------------- */}
      <Paso n={2} titulo="Aeronave libre" estado={!r1 ? 'pendiente' : aeronave !== null ? 'hecho' : 'activo'}>
        {!r1 ? (
          <p className="muted">Primero, la ruta y las horas.</p>
        ) : (
          <>
            <p className="texto-2">
              Operativa, con autonomía para la ruta, sin otro vuelo con horas previstas solapadas y sin mantenimiento en ese horario: las mismas condiciones que{' '}
              <code>sp_validar_aeronave</code>, escritas como <code>NOT EXISTS</code>.
            </p>
            <label className="asis-inline">
              Aerolínea{' '}
              <select
                className="boton peque"
                value={aerolinea ?? ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setAerolinea(id);
                  // Puertas y pistas no dependen de la aerolínea: se conservan
                  p2.reset();
                  setAeronave(null);
                  p4.reset();
                  setSeleccion(new Map());
                  p5.reset();
                  p2.mutate(id);
                }}
              >
                {r1.aerolineas.map((a) => (
                  <option key={a.id_aerolinea} value={a.id_aerolinea}>
                    {a.codigo_iata} · {a.nombre} ({a.vuelos_ruta ? `${num(a.vuelos_ruta, 0)} vuelos en la ruta` : 'no vuela la ruta'})
                  </option>
                ))}
              </select>
            </label>
            {p2.isPending && <Cargando texto="Buscando aeronaves libres…" />}
            {p2.isError && <MensajeError error={p2.error} reintentar={() => aerolinea !== null && p2.mutate(aerolinea)} />}
            {p2.data && <TablaAeronaves r={p2.data} elegida={aeronave} elegir={elegirAeronave} />}
          </>
        )}
      </Paso>

      {/* ---------------- Paso 3 ---------------- */}
      <Paso n={3} titulo={`Puerta y pista en ${r1?.ruta.origen ?? 'el origen'}`} estado={!r1 ? 'pendiente' : p3.data ? 'hecho' : 'activo'}>
        {!r1 ? (
          <p className="muted">Primero, la ruta y las horas.</p>
        ) : (
          <>
            <p className="texto-2">
              Una puerta está ocupada de 45 min antes de la salida a 10 min después (<code>sp_validar_puerta</code>); dos salidas por la misma pista deben separarse 2
              min (<code>sp_validar_pista</code>). Las dos admiten NULL, como en los datos.
            </p>
            {p3.isPending && <Cargando texto="Buscando puertas y pistas…" />}
            {p3.isError && <MensajeError error={p3.error} reintentar={() => p3.mutate()} />}
            {p3.data && (
              <>
                <div className="dos-columnas asis-recursos">
                  <ListaRecurso
                    titulo="Puerta"
                    nombre="puerta"
                    elegida={puerta}
                    elegir={(v) => {
                      setPuerta(v);
                      p5.reset();
                    }}
                    opciones={p3.data.puertas.map((x) => ({ id: x.id_puerta, texto: `${x.terminal} · ${x.codigo}`, ocupada: x.ocupada_por }))}
                  />
                  <ListaRecurso
                    titulo="Pista"
                    nombre="pista"
                    elegida={pista}
                    elegir={(v) => {
                      setPista(v);
                      p5.reset();
                    }}
                    opciones={p3.data.pistas.map((x) => ({ id: x.id_pista, texto: `${x.designacion} · ${num(x.longitud_m, 0)} m`, ocupada: x.ocupada_por }))}
                  />
                </div>
                <p className="muted" style={{ fontSize: '.82rem' }}>
                  Puedes elegir una ocupada: el INSERT del paso 5 fallará con el error real del trigger.
                </p>
                <VerSql consultas={p3.data.consultas} />
              </>
            )}
          </>
        )}
      </Paso>

      {/* ---------------- Paso 4 ---------------- */}
      <Paso n={4} titulo="Tripulación con descanso" estado={!p4.data && !p4.isPending ? 'pendiente' : tripulacionOk ? 'hecho' : 'activo'}>
        {aeronave === null ? (
          <p className="muted">Primero, la aeronave.</p>
        ) : (
          <>
            {p4.isPending && <Cargando texto="Buscando tripulación libre…" />}
            {p4.isError && <MensajeError error={p4.error} reintentar={() => p4.mutate(aeronave)} />}
            {p4.data && (
              <TablaTripulacion
                r={p4.data}
                seleccion={seleccion}
                cambiar={(id, f) => {
                  setSeleccion((s) => {
                    const n = new Map(s);
                    if (f) n.set(id, f);
                    else n.delete(id);
                    return n;
                  });
                  p5.reset();
                }}
                cuenta={cuenta}
              />
            )}
          </>
        )}
      </Paso>

      {/* ---------------- Paso 5 ---------------- */}
      <Paso n={5} titulo="INSERT validado por los triggers" estado={!listo ? 'pendiente' : r5?.resultado === 'ok' ? 'hecho' : 'activo'}>
        {!listo ? (
          <p className="muted">Faltan la aeronave o la tripulación completa.</p>
        ) : (
          <>
            <p className="texto-2">
              En una transacción con <code>{catalogo.usuario}</code>: comprueba las reglas del asistente, calcula el número de vuelo ({catalogo.marca.descripcion}, p.
              ej. <code>{catalogo.marca.ejemplo}</code>), inserta el vuelo (<code>trg_vuelo_bi</code>) y un tripulante por sentencia (<code>trg_tripulacion_bi</code>).
              Estado <code>programado</code>, sin horas reales.
            </p>
            <SelectorModo modo={modo} setModo={(m) => (setModo(m), p5.reset())} operacion="INSERT" nombre="modo-asistente" />
            <div className="crud-botones acciones">
              <button className={`boton ${modo === 'confirmar' ? 'peligro' : 'primario'}`} onClick={() => p5.mutate()} disabled={p5.isPending || !catalogo.rwConfigurado}>
                {p5.isPending ? 'Ejecutando…' : modo === 'confirmar' ? 'Crear el vuelo (COMMIT)' : 'Simular el INSERT (ROLLBACK)'}
              </button>
              {!catalogo.rwConfigurado && (
                <span className="aviso">
                  Falta <code>DB_RW_PASSWORD</code> en <code>app/backend/.env</code>.
                </span>
              )}
            </div>
            {p5.isError && <MensajeError error={p5.error} />}
            {r5 && <ResultadoCrear r={r5} />}
          </>
        )}
      </Paso>
    </div>
  );
}

function TablaAeronaves({ r, elegida, elegir }: { r: RespuestaAeronaves; elegida: number | null; elegir: (id: number) => void }) {
  const f = r.flota;
  const tiles: [string, number][] = [
    ['Flota de la aerolínea', f.flota],
    ['No operativas', f.no_operativas],
    ['Sin autonomía', f.sin_autonomia],
    ['Con vuelo a esa hora', f.con_vuelo_solapado],
    ['En mantenimiento', f.en_mantenimiento],
    ['Libres', f.libres],
  ];
  return (
    <>
      <div className="tiles asis-embudo">
        {tiles.map(([t, v], i) => (
          <div key={t} className={`tile ${i === tiles.length - 1 ? 'heroe' : ''}`}>
            <div className="etq">{t}</div>
            <div className="val">{num(v, 0)}</div>
          </div>
        ))}
      </div>
      {!r.aeronaves.length ? (
        <p className="aviso">Ninguna aeronave libre: prueba otra hora u otra aerolínea.</p>
      ) : (
        <div className="tabla-envoltura">
          <table className="datos asis-tabla">
            <caption className="sr-only">Aeronaves libres</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Elegir</span>
                </th>
                <th scope="col">Matrícula</th>
                <th scope="col">Modelo</th>
                <th scope="col">Plazas</th>
                <th scope="col">Autonomía</th>
                <th scope="col">Último vuelo (antes)</th>
                <th scope="col">Escala</th>
              </tr>
            </thead>
            <tbody>
              {r.aeronaves.map((a: AeronaveLibre) => (
                <tr key={a.id_aeronave} className={a.id_aeronave === elegida ? 'resaltada' : undefined} onClick={() => elegir(a.id_aeronave)}>
                  <td>
                    <input
                      type="radio"
                      name="aeronave"
                      checked={a.id_aeronave === elegida}
                      onChange={() => elegir(a.id_aeronave)}
                      aria-label={`Elegir ${a.matricula}`}
                    />
                  </td>
                  <td>
                    <code>{a.matricula}</code>
                  </td>
                  <td>
                    {a.fabricante} {a.modelo}
                  </td>
                  <td className="num">{num(a.capacidad_total, 0)}</td>
                  <td className="num">{num(a.autonomia_km, 0)} km</td>
                  <td>
                    {a.ultimo_vuelo ? (
                      <>
                        {a.ultimo_vuelo} → {a.ultimo_destino}, {fechaHora(a.ultima_llegada)}{' '}
                        {a.en_origen ? <Insignia estado="OK" texto="en el origen" /> : <span className="muted">(en otro aeropuerto)</span>}
                      </>
                    ) : (
                      <span className="muted">sin vuelos antes</span>
                    )}
                  </td>
                  <td className="num">{a.escala_min === null ? '—' : duracion(a.escala_min)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: '.82rem' }}>
        {r.aeronaves.length < f.libres ? `Las ${r.aeronaves.length} primeras de ${num(f.libres, 0)} libres. ` : ''}Orden: primero las que ya están en el aeropuerto
        de origen (su último vuelo aterrizó allí) y con 45 min de escala o más.
      </p>
      <VerSql consultas={r.consultas} />
    </>
  );
}

function ListaRecurso({
  titulo,
  nombre,
  opciones,
  elegida,
  elegir,
}: {
  titulo: string;
  nombre: string;
  opciones: { id: number; texto: string; ocupada: string | null }[];
  elegida: number | null;
  elegir: (id: number | null) => void;
}) {
  const libres = opciones.filter((o) => !o.ocupada).length;
  return (
    <fieldset className="asis-recurso">
      <legend>
        {titulo}: {libres} libres de {opciones.length}
      </legend>
      <div className="asis-lista-radio">
        <label>
          <input type="radio" name={nombre} checked={elegida === null} onChange={() => elegir(null)} /> Sin {titulo.toLowerCase()} (NULL)
        </label>
        {opciones.map((o) => (
          <label key={o.id} className={o.ocupada ? 'ocupada' : undefined}>
            <input type="radio" name={nombre} checked={elegida === o.id} onChange={() => elegir(o.id)} /> {o.texto}{' '}
            {o.ocupada ? <span className="asis-ocupada">ocupada por {o.ocupada}</span> : <span className="muted">libre</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TablaTripulacion({
  r,
  seleccion,
  cambiar,
  cuenta,
}: {
  r: RespuestaTripulacion;
  seleccion: Seleccion;
  cambiar: (id: number, f: Funcion | null) => void;
  cuenta: (f: Funcion) => number;
}) {
  const nec = r.necesarios;
  const requisitos: [Funcion, number, string][] = [
    ['comandante', 1, '1'],
    ['copiloto', 1, '1'],
    ['jefe_cabina', 1, '1'],
    ['tcp', nec.tcp - 1, `${nec.tcp - 1} o más`],
  ];
  return (
    <>
      <p className="texto-2">
        {r.aeronave.matricula} ({r.aeronave.modelo}, {num(r.aeronave.capacidad_total, 0)} plazas) necesita comandante, copiloto y{' '}
        <strong>{nec.tcp} tripulantes de cabina</strong> (<code>GREATEST(2, CEIL(plazas / 50))</code>, la regla de los datos generados): jefe de cabina + {nec.tcp - 1}{' '}
        TCP. Todos de {r.aeronave.aerolinea_iata}. Un tripulante ocupa de 60 min antes de la salida a 45 min después de la llegada (
        <code>sp_validar_descanso</code>).
      </p>
      <ul className="asis-requisitos" aria-label="Tripulación elegida">
        {requisitos.map(([f, min, txt]) => {
          const n = cuenta(f);
          const ok = f === 'tcp' ? n >= min : n === min;
          return (
            <li key={f}>
              <Insignia estado={ok ? 'OK' : 'REVISAR'} texto={`${NOMBRE_FUNCION[f]}: ${n} (${txt})`} />
            </li>
          );
        })}
      </ul>
      <div className="asis-roles">
        {(['piloto', 'copiloto', 'tcp'] as const).map((rol) => {
          const lista = r.candidatos.filter((c) => c.rol === rol);
          return (
            <fieldset key={rol} className="asis-recurso">
              <legend>
                {NOMBRE_ROL[rol]}: {num(lista[0]?.libres ?? 0, 0)} libres de {num(r.plantilla[rol] ?? 0, 0)}
              </legend>
              {!lista.length && <p className="aviso">Nadie con descanso suficiente a esa hora.</p>}
              <div className="asis-lista-radio">
                {lista.map((c: CandidatoTripulacion) => (
                  <label key={c.id_empleado}>
                    <select
                      className="boton peque"
                      value={seleccion.get(c.id_empleado) ?? ''}
                      onChange={(e) => cambiar(c.id_empleado, (e.target.value || null) as Funcion | null)}
                      aria-label={`Función de ${c.nombre} ${c.apellidos}`}
                    >
                      <option value="">—</option>
                      {FUNCIONES_ROL[rol].map((f) => (
                        <option key={f} value={f}>
                          {NOMBRE_FUNCION[f]}
                        </option>
                      ))}
                    </select>{' '}
                    {c.nombre} {c.apellidos} <span className="muted">#{c.id_empleado}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
      <p className="muted" style={{ fontSize: '.82rem' }}>
        La tripulación del proyecto es sintética y no sigue a los aviones de aeropuerto en aeropuerto, así que no se ordena por ubicación (solo el 6 % de los
        enlaces encadena destino y origen, frente al 89 % de las aeronaves).
      </p>
      <VerSql consultas={r.consultas} />
    </>
  );
}

function FilaClaveValor({ fila }: { fila: Record<string, unknown> }) {
  return (
    <div className="tabla-envoltura">
      <table className="datos crud-fila">
        <tbody>
          {Object.entries(fila).map(([k, v]) => (
            <tr key={k}>
              <th scope="row">
                <code>{k}</code>
              </th>
              <td className={v === null ? 'nulo' : undefined}>{v === null ? 'NULL' : String(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResultadoCrear({ r }: { r: ResultadoCrearVuelo }) {
  const simulado = r.final === 'ROLLBACK';
  return (
    <section className="crud-resultado" aria-live="polite" aria-label="Resultado">
      <div className="rastro">
        <Insignia estado={r.resultado === 'ok' ? 'OK' : 'FALLO'} texto={r.resultado === 'ok' ? 'Los triggers aceptan el vuelo' : 'MySQL rechaza el vuelo'} />
        <span className={`chip ${simulado ? '' : 'err'}`}>
          {simulado ? (r.modo === 'confirmar' ? 'ROLLBACK por el error: no se ha guardado nada' : 'Simulado: ROLLBACK, no se ha guardado nada') : 'COMMIT: guardado en la base'}
        </span>
        <span className="muted">{ms(r.ms)} en total</span>
      </div>
      {r.error && (
        <>
          {r.fallo && (
            <p style={{ margin: 0 }}>
              Falla en: <code>{r.fallo}</code>
            </p>
          )}
          <CalloutError error={r.error} />
        </>
      )}
      {r.resultado === 'ok' && r.vuelo && (
        <>
          <p className="nota">
            {simulado ? (
              <>
                Así quedaría <strong>{r.numero_vuelo}</strong> dentro de la transacción (id {r.id_vuelo}). El ROLLBACK lo descarta, pero el AUTO_INCREMENT ya ha gastado
                ese id.
              </>
            ) : (
              <>
                Vuelo <strong>{r.numero_vuelo}</strong> creado con id {r.id_vuelo} y {r.tripulacion.length} tripulantes.{' '}
                <Link to={rutaExplorador('vuelo', [{ columna: 'id_vuelo', op: 'igual', valor: String(r.id_vuelo) }])}>Verlo en el explorador</Link> ·{' '}
                <Link to={rutaExplorador('tripulacion_vuelo', [{ columna: 'id_vuelo', op: 'igual', valor: String(r.id_vuelo) }])}>su tripulación</Link>
              </>
            )}
          </p>
          <div className="dos-columnas">
            <FilaClaveValor fila={r.vuelo} />
            <div className="tabla-envoltura">
              <table className="datos">
                <caption className="sr-only">Tripulación insertada</caption>
                <thead>
                  <tr>
                    <th scope="col">Función</th>
                    <th scope="col">Empleado</th>
                  </tr>
                </thead>
                <tbody>
                  {r.tripulacion.map((t) => (
                    <tr key={String(t.id_empleado)}>
                      <td>{NOMBRE_FUNCION[t.funcion as Funcion]}</td>
                      <td>
                        {String(t.nombre)} {String(t.apellidos)} <span className="muted">#{String(t.id_empleado)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {r.insert && (
        <SqlBloque
          titulo={<>INSERT del vuelo · usuario app_rw</>}
          variantes={[
            { id: 'param', etiqueta: 'Con ?', sql: r.insert.texto },
            { id: 'valores', etiqueta: 'Con valores', sql: r.insert.conValores },
          ]}
        />
      )}
      <Transaccion pasos={r.pasos} />
    </section>
  );
}

// ------------------------------------------------------------------
// Generación automática
// ------------------------------------------------------------------
function Generador({
  catalogo,
  ruta,
  alEscribir,
}: {
  catalogo: CatalogoAsistente;
  ruta: { id: string; salida: string; info: RespuestaRuta | null };
  alEscribir: () => void;
}) {
  const [idRuta, setIdRuta] = useState(ruta.id);
  const [salida, setSalida] = useState(ruta.salida);
  const [aerolinea, setAerolinea] = useState('');
  const [n, setN] = useState(3);
  const [separacion, setSeparacion] = useState(60);
  const [modo, setModo] = useState<ModoEscritura>('simular');

  // Lo que se elija en el paso 1 se copia aquí (se puede cambiar después)
  useEffect(() => {
    if (ruta.id) setIdRuta(ruta.id);
    if (ruta.salida) setSalida(ruta.salida);
    setAerolinea('');
  }, [ruta.id, ruta.salida]);

  const gen = useMutation({
    mutationFn: () =>
      postJson<ResultadoGenerar>('/api/asistente/generar', undefined, {
        id_ruta: Number(idRuta),
        salida_prevista: aApi(salida),
        id_aerolinea: aerolinea ? Number(aerolinea) : null,
        n,
        separacion_min: separacion,
        modo,
      }),
    onSuccess: (r) => {
      if (r.final === 'COMMIT' && r.creados) alEscribir();
    },
  });
  const r = gen.data;
  const aerolineas = ruta.info && String(ruta.info.ruta.id_ruta) === idRuta ? ruta.info.aerolineas : null;

  return (
    <section className="tarjeta asis-generar" aria-labelledby="generar-titulo">
      <h2 id="generar-titulo">Generar vuelos automáticamente</h2>
      <p className="texto-2">
        Elige con SQL la primera aeronave libre (prioridad: ya está en el origen), la primera puerta y pista libres (o NULL si no hay) y la tripulación libre de cada
        rol, y los inserta. Los N vuelos van en una sola transacción con un <code>SAVEPOINT</code> por vuelo: si uno choca con un trigger se deshace solo ese y se
        sigue con el siguiente. Cada vuelo ve lo que insertaron los anteriores, así que no se repiten recursos. Si no hay aeronave o tripulación, el vuelo se omite
        y se explica por qué.
      </p>
      <form
        className="asis-form"
        onSubmit={(e) => {
          e.preventDefault();
          gen.mutate();
        }}
      >
        <div className="crud-campo asis-ruta">
          <span className="crud-etiqueta">Ruta</span>
          <FkBuscador
            tabla="vuelo"
            columna="id_ruta"
            valor={idRuta}
            onCambio={(v) => {
              setIdRuta(v);
              setAerolinea('');
              gen.reset();
            }}
            etiquetaCampo="Ruta de los vuelos generados"
          />
        </div>
        <label className="crud-campo">
          <span className="crud-etiqueta">Primera salida (UTC)</span>
          <input type="datetime-local" value={salida} min={aInput(catalogo.fechas.min)} max={aInput(catalogo.fechas.max)} required onChange={(e) => setSalida(e.target.value)} />
        </label>
        <label className="crud-campo">
          <span className="crud-etiqueta">Aerolínea</span>
          <select className="boton" value={aerolinea} onChange={(e) => setAerolinea(e.target.value)}>
            <option value="">La que más vuela la ruta</option>
            {aerolineas?.map((a) => (
              <option key={a.id_aerolinea} value={a.id_aerolinea}>
                {a.codigo_iata} · {a.nombre}
              </option>
            ))}
          </select>
          {!aerolineas && <span className="crud-ayuda muted">Busca la ruta en el paso 1 para elegir otra.</span>}
        </label>
        <label className="crud-campo">
          <span className="crud-etiqueta">Número de vuelos (1-{catalogo.maxGenerar})</span>
          <input type="number" min={1} max={catalogo.maxGenerar} value={n} onChange={(e) => setN(Math.max(1, Math.min(catalogo.maxGenerar, Number(e.target.value) || 1)))} />
        </label>
        <label className="crud-campo">
          <span className="crud-etiqueta">Separación entre salidas (min)</span>
          <input type="number" min={5} max={1440} step={5} value={separacion} onChange={(e) => setSeparacion(Math.max(5, Math.min(1440, Number(e.target.value) || 60)))} />
        </label>
        <div style={{ gridColumn: '1 / -1' }}>
          <SelectorModo modo={modo} setModo={(m) => (setModo(m), gen.reset())} operacion="INSERT" nombre="modo-generar" />
        </div>
        <div className="asis-enviar">
          <button className={`boton ${modo === 'confirmar' ? 'peligro' : 'primario'}`} type="submit" disabled={!/^\d+$/.test(idRuta) || !salida || gen.isPending || !catalogo.rwConfigurado}>
            {gen.isPending ? 'Generando…' : modo === 'confirmar' ? `Generar ${n} (COMMIT)` : `Simular ${n} (ROLLBACK)`}
          </button>
        </div>
      </form>
      {gen.isPending && <Cargando texto={`Generando ${n} vuelos…`} />}
      {gen.isError && <MensajeError error={gen.error} />}
      {r && <ResultadoGeneracion r={r} />}
    </section>
  );
}

function ResultadoGeneracion({ r }: { r: ResultadoGenerar }) {
  const simulado = r.final === 'ROLLBACK';
  const omitidos = r.vuelos.filter((v) => v.resultado !== 'creado').length;
  return (
    <section className="crud-resultado" aria-live="polite" aria-label="Vuelos generados">
      <div className="rastro">
        <Insignia
          estado={r.creados === r.vuelos.length ? 'OK' : r.creados ? 'REVISAR' : 'FALLO'}
          texto={`${r.creados} de ${r.vuelos.length} vuelos pasan los triggers${omitidos ? `, ${omitidos} omitidos o rechazados` : ''}`}
        />
        <span className={`chip ${simulado ? '' : 'err'}`}>{simulado ? 'Simulado: ROLLBACK, no se ha guardado nada' : 'COMMIT: guardado en la base'}</span>
        <span className="muted">
          {r.aerolinea.codigo_iata} · {r.ruta.origen} → {r.ruta.destino} · {duracion(r.duracion.minutos)} por vuelo ({r.duracion.fuente === 'historial' ? 'media de la ruta' : 'estimada'}) ·{' '}
          {ms(r.ms)}
        </span>
      </div>
      <div className="tabla-envoltura">
        <table className="datos asis-tabla">
          <caption className="sr-only">Vuelos generados</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Salida → llegada (UTC)</th>
              <th scope="col">Resultado</th>
              <th scope="col">Número</th>
              <th scope="col">Aeronave</th>
              <th scope="col">Puerta</th>
              <th scope="col">Pista</th>
              <th scope="col">Tripulación</th>
            </tr>
          </thead>
          <tbody>
            {r.vuelos.map((v) => (
              <tr key={v.n}>
                <td className="num">{v.n}</td>
                <td>
                  {fechaHora(v.salida)} → {v.llegada.slice(11, 16)}
                </td>
                <td>
                  <Insignia estado={v.resultado === 'creado' ? 'OK' : v.resultado === 'error' ? 'FALLO' : 'REVISAR'} texto={v.resultado} />
                </td>
                <td>
                  {v.numero_vuelo && v.resultado === 'creado' && !simulado && v.id_vuelo ? (
                    <Link to={rutaExplorador('vuelo', [{ columna: 'id_vuelo', op: 'igual', valor: String(v.id_vuelo) }])}>
                      <code>{v.numero_vuelo}</code>
                    </Link>
                  ) : (
                    <code>{v.numero_vuelo ?? '—'}</code>
                  )}
                </td>
                <td>
                  {v.aeronave ? (
                    <>
                      <code>{v.aeronave.matricula}</code> {v.aeronave.en_origen && <span className="muted">(en origen)</span>}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className={v.puerta ? undefined : 'nulo'}>{v.puerta?.nombre ?? 'NULL'}</td>
                <td className={v.pista ? undefined : 'nulo'}>{v.pista?.designacion ?? 'NULL'}</td>
                <td title={v.tripulacion.map((t) => `${NOMBRE_FUNCION[t.funcion]}: ${t.nombre}`).join('\n')}>{v.tripulacion.length || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.vuelos
        .filter((v) => v.motivo || v.error)
        .map((v) => (
          <div key={v.n}>
            <p style={{ margin: '0 0 6px' }}>
              <strong>Vuelo {v.n}</strong> ({fechaHora(v.salida)}): {v.motivo}
            </p>
            {v.error && <CalloutError error={v.error} />}
          </div>
        ))}
      {r.vuelos.some((v) => v.resultado === 'creado' && (!v.puerta || !v.pista)) && (
        <p className="muted" style={{ fontSize: '.85rem', margin: 0 }}>
          NULL en puerta o pista: a esa hora no quedaba ninguna libre en {r.ruta.origen}, y el vuelo se crea sin ella (los datos lo permiten y el trigger no valida NULL).
        </p>
      )}
      <p className="muted" style={{ fontSize: '.85rem', margin: 0 }}>
        El SQL de abajo es el del primer vuelo: ruta y aerolíneas con app_ro, y la búsqueda de recursos dentro de la transacción (app_rw), para que vea los vuelos ya
        insertados.
      </p>
      <VerSql consultas={r.consultas} usuario="app_ro y app_rw" />
      <Transaccion pasos={r.pasos} />
    </section>
  );
}

// ------------------------------------------------------------------
// Vuelos del asistente: lista, recuentos y borrado
// ------------------------------------------------------------------
function Creados({ catalogo, alEscribir }: { catalogo: CatalogoAsistente; alEscribir: () => void }) {
  const q = useQuery({
    queryKey: ['asistente-creados'],
    queryFn: ({ signal }) => getJson<RespuestaCreados>('/api/asistente/creados', signal),
  });
  const [modo, setModo] = useState<ModoEscritura>('simular');
  const [texto, setTexto] = useState('');
  const borrar = useMutation({
    mutationFn: () => enviarJson<ResultadoBorrarCreados>('DELETE', '/api/asistente/creados', modo === 'confirmar' ? { modo, confirmacion: texto } : { modo }),
    onSuccess: (r) => {
      if (r.final === 'COMMIT') {
        setTexto('');
        alEscribir();
      }
    },
  });
  const d = q.data;
  const prefijos = useMemo(() => [...new Set(d?.vuelos.map((v) => v.numero_vuelo.slice(0, 3)) ?? [])], [d]);

  return (
    <section className="tarjeta" aria-labelledby="creados-titulo">
      <h2 id="creados-titulo">Vuelos creados con el asistente</h2>
      <p className="texto-2">
        Llevan la marca <code>{catalogo.marca.descripcion}</code> (los del BTS son IATA + 1-4 cifras), así que se localizan con{' '}
        <code>
          numero_vuelo LIKE '{catalogo.marca.like}' AND numero_vuelo REGEXP '{catalogo.marca.regexp}'
        </code>
        .
      </p>
      {q.isPending && <Cargando />}
      {q.isError && <MensajeError error={q.error} reintentar={() => q.refetch()} />}
      {d && (
        <>
          <div className="rastro">
            {(['vuelo', 'tripulacion_vuelo'] as const).map((t) => (
              <Insignia
                key={t}
                estado={d.recuentos[t] === d.referencia[t] ? 'COINCIDE' : 'DIFIERE'}
                texto={`${t}: ${num(d.recuentos[t], 0)} (README: ${num(d.referencia[t], 0)})`}
              />
            ))}
            <button className="boton peque" onClick={() => q.refetch()} disabled={q.isFetching}>
              {q.isFetching ? 'Contando…' : 'Volver a contar'}
            </button>
          </div>
          {!d.vuelos.length ? (
            <p className="muted">No hay vuelos del asistente en la base.</p>
          ) : (
            <>
              <div className="tabla-envoltura">
                <table className="datos">
                  <caption className="sr-only">Vuelos del asistente</caption>
                  <thead>
                    <tr>
                      <th scope="col">id_vuelo</th>
                      <th scope="col">Número</th>
                      <th scope="col">Ruta</th>
                      <th scope="col">Salida → llegada (UTC)</th>
                      <th scope="col">Aeronave</th>
                      <th scope="col">Tripulantes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.vuelos.map((v) => (
                      <tr key={v.id_vuelo}>
                        <td className="num">
                          <Link to={rutaExplorador('vuelo', [{ columna: 'id_vuelo', op: 'igual', valor: String(v.id_vuelo) }])}>{v.id_vuelo}</Link>
                        </td>
                        <td>
                          <code>{v.numero_vuelo}</code>
                        </td>
                        <td>{v.ruta}</td>
                        <td>
                          {fechaHora(v.salida_prevista)} → {v.llegada_prevista.slice(11, 16)}
                        </td>
                        <td>
                          <code>{v.matricula}</code>
                        </td>
                        <td className="num">{v.tripulantes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ fontSize: '.85rem' }}>
                En el explorador:{' '}
                {prefijos.map((p, i) => (
                  <span key={p}>
                    {i > 0 && ' · '}
                    <Link to={rutaExplorador('vuelo', [{ columna: 'numero_vuelo', op: 'empieza', valor: p }])}>vuelo con número {p}…</Link>
                  </span>
                ))}
              </p>
            </>
          )}

          <h3>Borrar los vuelos del asistente</h3>
          <p className="texto-2">
            Borra su tripulación y después los vuelos (las FK no tienen ON DELETE CASCADE), en una transacción. Primero localiza los ids sin bloquear y luego bloquea
            solo esas filas por clave (<code>FOR UPDATE</code>).
          </p>
          <SelectorModo modo={modo} setModo={(m) => (setModo(m), borrar.reset())} operacion="DELETE" nombre="modo-borrar" />
          <div className="crud-botones acciones">
            {modo === 'confirmar' && (
              <label>
                Escribe <code>{catalogo.confirmacionBorrar}</code>{' '}
                <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label={`Escribe ${catalogo.confirmacionBorrar} para confirmar`} autoComplete="off" />
              </label>
            )}
            <button
              className={`boton ${modo === 'confirmar' ? 'peligro' : ''}`}
              disabled={borrar.isPending || !d.vuelos.length || (modo === 'confirmar' && texto !== catalogo.confirmacionBorrar) || !catalogo.rwConfigurado}
              onClick={() => borrar.mutate()}
            >
              {modo === 'confirmar' ? `Borrar ${d.vuelos.length} vuelos (COMMIT)` : 'Simular el borrado (ROLLBACK)'}
            </button>
          </div>
          {borrar.isError && <MensajeError error={borrar.error} />}
          {borrar.data && (
            <section className="crud-resultado" aria-live="polite">
              <div className="rastro">
                <Insignia estado={borrar.data.resultado === 'ok' ? 'OK' : 'FALLO'} texto={`${borrar.data.vuelos} vuelos y ${borrar.data.tripulantes} tripulantes`} />
                <span className={`chip ${borrar.data.final === 'COMMIT' ? 'err' : ''}`}>
                  {borrar.data.final === 'COMMIT' ? 'COMMIT: borrados' : 'Simulado: ROLLBACK, siguen en la base'}
                </span>
                <span className="muted">{ms(borrar.data.ms)}</span>
              </div>
              {borrar.data.error && <CalloutError error={borrar.data.error} />}
              <Transaccion pasos={borrar.data.pasos} />
            </section>
          )}

          <h3>Comprobar que la base queda como estaba</h3>
          <ol className="lista-reglas">
            <li>Borra aquí los vuelos del asistente (modo confirmar) y pulsa «Volver a contar»: las dos cifras deben coincidir con el README.</li>
            <li>
              En Workbench, abre <code>sql/verificar_aeropuerto.sql</code> y ejecútalo entero (Ctrl+Shift+Enter, tarda varios minutos).
            </li>
            <li>
              Mira el resumen o la página <Link to="/calidad">Calidad de datos</Link>: 0 FALLO y el mismo REVISAR de siempre (≈820 solapes de horas reales).
            </li>
          </ol>
          <p className="muted" style={{ fontSize: '.85rem' }}>
            Mientras existan vuelos del asistente, la verificación da FALLO en los recuentos de <code>vuelo</code> y <code>tripulacion_vuelo</code>, en «no cancelado
            sin horas reales» y en «vuelos operados sin los 5 eventos base»: son vuelos programados que aún no han volado, y esas comprobaciones son para los vuelos del
            BTS.
          </p>
          <VerSql consultas={d.consultas} />
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------
// Página
// ------------------------------------------------------------------
export function Asistente() {
  const clienteQuery = useQueryClient();
  const cat = useQuery({
    queryKey: ['asistente'],
    queryFn: ({ signal }) => getJson<CatalogoAsistente>('/api/asistente', signal),
    staleTime: 5 * 60_000,
  });
  const [ruta, setRuta] = useState<{ id: string; salida: string; info: RespuestaRuta | null }>({ id: '', salida: '2026-01-08T14:00', info: null });

  // Tras un COMMIT: la lista de creados y todo lo que lee vuelo o tripulacion_vuelo
  const alEscribir = () => {
    clienteQuery.invalidateQueries({ queryKey: ['asistente-creados'] });
    clienteQuery.invalidateQueries({ queryKey: ['explorador'] });
    clienteQuery.invalidateQueries({ queryKey: ['explorador-lista'] });
    clienteQuery.invalidateQueries({ queryKey: ['consulta'] });
    clienteQuery.invalidateQueries({ queryKey: ['proyecto'] });
    clienteQuery.invalidateQueries({ queryKey: ['cifras'] });
  };

  return (
    <article className="pagina-doc asistente">
      <header className="cabecera-consulta">
        <h1>Asistente de vuelos</h1>
        <p className="pregunta">
          Crear un vuelo paso a paso eligiendo con SQL los recursos libres (aeronave, puerta, pista y tripulación), o generar varios automáticamente. Cada paso enseña
          su SQL; al final deciden los triggers.
        </p>
      </header>

      {cat.isPending && <Cargando />}
      {cat.isError && <MensajeError error={cat.error} reintentar={() => cat.refetch()} />}
      {cat.data && (
        <>
          <div className="callout st-error" role="note">
            <strong>Confirmar modifica datos reales.</strong> El modo por defecto es <strong>simular</strong> (siempre ROLLBACK). Si confirmas, borra después los
            vuelos de prueba al final de esta página para que <code>sql/verificar_aeropuerto.sql</code> vuelva a dar 0 FALLO.
            <details style={{ marginTop: 8 }}>
              <summary>Copia de seguridad antes de confirmar</summary>
              <Copiable texto={cat.data.copia.comando} />
              <p className="muted" style={{ fontSize: '.85rem', margin: '6px 0 0' }}>
                Para volver a ese estado: {cat.data.copia.restaurar}.
              </p>
            </details>
          </div>

          <AsistentePasos catalogo={cat.data} alEscribir={alEscribir} alCambiarRuta={(id, salida, info) => setRuta({ id, salida, info })} />
          <Generador catalogo={cat.data} ruta={ruta} alEscribir={alEscribir} />
          <Creados catalogo={cat.data} alEscribir={alEscribir} />
        </>
      )}
    </article>
  );
}
