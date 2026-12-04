export type Valor = string | number | null;
export type Fila = Record<string, Valor>;

export interface ParamUI {
  nombre: string;
  etiqueta: string;
  tipo: 'entero' | 'fecha' | 'aeropuerto';
  defecto: string | number;
  min?: number | string;
  max?: number | string;
  ayuda?: string;
}

export interface MetaConsulta {
  id: string;
  numero: string;
  titulo: string;
  pregunta: string;
  tecnicas: string;
  nota: string | null;
  parametros: ParamUI[];
  sinParametros: string | null;
  timeoutMs: number;
}

export interface Campo {
  nombre: string;
  tipo?: number;
}

export interface RespuestaConsulta extends MetaConsulta {
  params: Record<string, string | number>;
  valores: (string | number)[];
  filas: Fila[];
  campos: Campo[];
  ms: number;
  desdeCache: boolean;
  sql: {
    ejecutado: string;
    conValores: string;
    original: string | null;
    archivo: string;
  };
}

export interface Salud {
  ok: boolean;
  servidor: string;
  version: string;
  /** Versión online: muestra de la base de datos y/o escrituras desactivadas (null en local) */
  demo: { soloLectura: boolean; muestra: boolean; desde: string; hasta: string } | null;
}

export interface AeropuertoOrigen {
  codigo_iata: string;
  nombre: string;
  ciudad: string;
  salidas: number;
}

// ---------- Fase 2 ----------
export interface Seccion {
  id: string;
  titulo: string;
  md: string;
}

export interface DocMarkdown {
  archivo: string;
  titulo: string;
  intro: string;
  secciones: Seccion[];
  modificado: string;
}

export interface CifraTabla {
  tabla: string;
  bloque: string;
  filas: number | null;
  referencia: number;
  coincide: boolean;
}

export interface Estructura {
  tablas: number;
  claves_foraneas: number;
  checks: number;
}

export interface RespuestaCifras {
  tablas: CifraTabla[];
  bloques: string[];
  totalFilas: number;
  totalReferencia: number;
  estructura: Estructura;
  estructuraReferencia: Estructura;
  rango: { primera_salida: string; ultima_salida: string };
  ms: { recuento: number; estructura: number; rango: number };
  medido: string;
  desdeCache: boolean;
  /** Versión online: la base de datos es una muestra; las referencias son las de la base completa */
  muestra: { hasta: string } | null;
  sql: { recuento: string; estructura: string; rango: string };
}

export type EstadoVerif = 'OK' | 'FALLO' | 'REVISAR' | 'INFO';

export interface FilaVerif {
  id: number;
  seccion: string;
  comprobacion: string;
  regla: string;
  esperado: number | null;
  valor: number | null;
  estado: EstadoVerif | null;
  sql: string | null;
}

export interface RespuestaCalidad {
  filas: FilaVerif[];
  total: number;
  resumen: Record<EstadoVerif, number>;
  secciones: string[];
  reglas: { regla: string; explicacion: string }[];
  creada: string | null;
  limitaciones: string[];
  archivoLimitaciones: string;
  ms: number;
  desdeCache: boolean;
  sql: { lectura: string; ejecucion: string; estado: string | null; archivo: string };
}

export interface Medicion {
  indice: string;
  consulta: string;
  motor: string;
  antesMs: number | null;
  despuesMs: number | null;
  antesTexto: string;
  despuesTexto: string;
  seccion: string;
}

export interface IndiceProyecto {
  id: string;
  consulta: string;
  nombre: string;
  tabla: string;
  columnas: string;
}

export interface DocRendimiento extends DocMarkdown {
  mediciones: Medicion[];
  indicesProyecto: IndiceProyecto[];
}

export interface RespuestaIndices {
  filas: { tabla: string; indice: string; no_unico: number; columnas: string; del_proyecto: boolean }[];
  ms: number;
  sql: string;
}

export interface RespuestaExplain {
  id: string;
  numero: string;
  servidor: string;
  version: string;
  formato: 'arbol' | 'json';
  plan: string;
  msPlan: number | null;
  msTotal: number;
  indiceEsperado: IndiceProyecto | null;
  usaIndice: boolean | null;
  valores: (string | number)[];
  sql: { ejecutado: string; conValores: string; archivo: string };
}

export interface ColumnaER {
  nombre: string;
  tipo: string;
  nulo: boolean;
  pk: boolean;
  fk: boolean;
  clave: string | null;
  defecto: string | null;
  extra: string | null;
}

export interface FkER {
  nombre: string;
  tabla: string;
  columnas: string[];
  tablaRef: string;
  columnasRef: string[];
  alActualizar: string;
  alBorrar: string;
}

export interface TablaER {
  nombre: string;
  bloque: string;
  filasEstimadas: number | null;
  motor: string | null;
  columnas: ColumnaER[];
  pk: string[];
  fks: FkER[];
  referenciadaPor: { tabla: string; nombre: string; columnas: string[] }[];
  unicos: { nombre: string; columnas: string; unico: boolean }[];
  checks: { nombre: string; condicion: string }[];
  indices: { nombre: string; columnas: string; unico: boolean }[];
}

export interface RespuestaModelo {
  tablas: TablaER[];
  fks: FkER[];
  resumen: { tablas: number; columnas: number; clavesForaneas: number; checks: number; checksSinTabla: number; indices: number };
  ms: number;
  desdeCache: boolean;
  sql: Record<string, string>;
}

// ---------------- Fase 3: demo de triggers ----------------
export interface ValidadorDemo {
  nombre: string;
  archivo: string;
  sql: string;
}

export interface CasoDemo {
  id: string;
  titulo: string;
  bloque: string;
  regla: string;
  escenario: string;
  esperado: { resultado: 'error' | 'ok'; errno: number | null; mensaje: string | null };
  sqlIntento: string;
  llamada: string;
  tablas: string[];
  validadores: ValidadorDemo[];
}

export interface RespuestaDemo {
  archivo: string;
  preparacion: string;
  casos: CasoDemo[];
  instalacion: { ok: boolean; motivo: string | null };
}

export interface ResultadoDemo {
  caso: string;
  resultado: 'error' | 'ok';
  paso: 'validacion' | 'preparacion' | 'intento';
  errno: number | null;
  estadoSql: string | null;
  mensaje: string | null;
  esperado: CasoDemo['esperado'];
  coincide: boolean;
  ms: number;
  rastro: { tablas: { tabla: string; antes: number; despues: number }[]; intacto: boolean; msConteo: number };
  sql: { llamada: string; conteo: string };
}

// ---------------- Fase 4: explorador de tablas ----------------
export type CategoriaCol = 'entero' | 'decimal' | 'float' | 'texto' | 'fecha' | 'fechahora' | 'enum';
export type OperadorFiltro = 'igual' | 'contiene' | 'empieza' | 'entre' | 'es_nulo' | 'no_es_nulo';

export interface ColumnaExpl {
  nombre: string;
  tipo: string;
  categoria: CategoriaCol;
  nulo: boolean;
  pk: boolean;
  fk: { tabla: string; columna: string } | null;
  opciones: string[] | null;
  origenOpciones: 'enum' | 'check' | null;
  indexada: boolean;
  operadores: OperadorFiltro[];
  defecto: string | null;
  auto: boolean;
  longitud: number | null;
}

export interface TablaExpl {
  nombre: string;
  bloque: string;
  columnas: ColumnaExpl[];
  pk: string[];
  etiqueta: string[];
  filasEstimadas: number | null;
  grande: boolean;
  indices: { nombre: string; columnas: string[]; unico: boolean }[];
  checks: { nombre: string; condicion: string }[];
  referenciadaPor: { tabla: string; columna: string }[];
}

export interface ListaExpl {
  tablas: { nombre: string; bloque: string; filasEstimadas: number | null; grande: boolean }[];
  umbralGrande: number;
  maxOffset: number;
  topeConteo: number;
  msFilas: number;
}

export interface FiltroExpl {
  columna: string;
  op: OperadorFiltro;
  valor?: string;
  valor2?: string;
}

export interface OrdenExpl {
  columna: string;
  dir: 'asc' | 'desc';
}

export type ModoExpl = 'inicio' | 'final' | 'siguiente' | 'anterior' | 'pagina';
export type ValorCursor = string | number | null;

export interface ConteoExpl {
  tipo: 'exacto' | 'tope' | 'estimado';
  valor: number | null;
  masDe: number | null;
  ms: number | null;
  sql: string;
  sqlConValores: string;
  error: string | null;
}

export interface RespuestaFilas {
  tabla: string;
  filas: Fila[];
  columnasCursor: string[];
  orden: (OrdenExpl & { usuario: boolean })[];
  paginacion: {
    tipo: 'keyset' | 'offset';
    keysetDisponible: boolean;
    offset: number | null;
    invertido: boolean;
    hayAnterior: boolean;
    haySiguiente: boolean;
  };
  conteo: ConteoExpl | null;
  avisos: { tipo: string; texto: string }[];
  sql: { texto: string; valores: unknown[]; conValores: string; ms: number };
}

export interface RespuestaPlan {
  filas: Fila[];
  campos: Campo[];
  ms: number;
  sql: string;
}

export interface RespuestaFk {
  tabla: string;
  columna: string;
  etiqueta: string[];
  opciones: { id: number; etiqueta: string | null }[];
  sql: string | null;
  ms: number;
}

// ------------------------------------------------------------------
// Fase 5: CRUD
// ------------------------------------------------------------------
export type ModoEscritura = 'simular' | 'confirmar';
export type OperacionCrud = 'insertar' | 'actualizar' | 'borrar';
export type ValorFormulario = string | number | null;

export interface TriggerTabla {
  nombre: string;
  momento: string;
  llama: string[];
  archivo: string;
}

export interface TablaCrudInfo {
  nombre: string;
  pk: string;
  editables: { insertar: string[]; actualizar: string[] };
  obligatorias: string[];
  triggers: TriggerTabla[];
  referenciadaPor: { tabla: string; columna: string }[];
  filasEstimadas: number | null;
}

export interface CatalogoCrud {
  tablas: TablaCrudInfo[];
  usuario: string;
  rwConfigurado: boolean;
  copia: { comando: string; restaurar: string };
}

export interface FilaCrud {
  tabla: string;
  id: number;
  fila: Record<string, unknown>;
  dependencias: { tabla: string; columna: string; filas: number; masDe: boolean }[];
  sql: { fila: string; dependencias: string | null };
  ms: number;
  confirmacion: string;
}

export interface ErrorTraducido {
  errno: number;
  estadoSql: string | null;
  mensaje: string;
  tipo: 'trigger' | 'unique' | 'fk_hijo' | 'fk_padre' | 'check' | 'columna' | 'bloqueo' | 'permiso' | 'otro';
  explicacion: string;
  origen: { nombre: string; archivo: string | null; sql: string | null } | null;
}

export interface ResultadoEscritura {
  tabla: string;
  operacion: OperacionCrud;
  modo: ModoEscritura;
  resultado: 'ok' | 'error';
  final: 'COMMIT' | 'ROLLBACK';
  id: number | null;
  filasAfectadas: number | null;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  cambios: { columna: string; antes: unknown; despues: unknown }[];
  error: ErrorTraducido | null;
  sql: { texto: string; valores: unknown[]; conValores: string };
  pasos: { sql: string; ms: number; filas?: number; errno?: number }[];
  ms: number;
}

// ------------------------------------------------------------------
// Fase 6: asistente de vuelos
// ------------------------------------------------------------------
export type Funcion = 'comandante' | 'copiloto' | 'jefe_cabina' | 'tcp';
export type Rol = 'piloto' | 'copiloto' | 'tcp';

export interface ConsultaVista {
  titulo: string;
  texto: string;
  valores: unknown[];
  conValores: string;
  ms: number;
  filas: number;
}

export interface CatalogoAsistente {
  marca: { descripcion: string; ejemplo: string; like: string; regexp: string };
  maxGenerar: number;
  fechas: { min: string; max: string };
  referencia: { vuelo: number; tripulacion_vuelo: number };
  rwConfigurado: boolean;
  usuario: string;
  confirmacionBorrar: string;
  copia: { comando: string; restaurar: string };
}

export interface InfoRuta {
  id_ruta: number;
  distancia_km: number;
  id_origen: number;
  origen: string;
  origen_nombre: string;
  origen_ciudad: string;
  id_destino: number;
  destino: string;
  destino_nombre: string;
  destino_ciudad: string;
  vuelos: number;
  duracion_media_min: number | null;
  duracion_min: number | null;
  duracion_max: number | null;
}

export interface AerolineaAsistente {
  id_aerolinea: number;
  codigo_iata: string;
  nombre: string;
  vuelos_ruta: number;
}

export interface RespuestaRuta {
  ruta: InfoRuta;
  duracion: { minutos: number; fuente: 'historial' | 'distancia' };
  salida_prevista: string;
  llegada_prevista: string;
  aerolineas: AerolineaAsistente[];
  consultas: ConsultaVista[];
}

export interface AeronaveLibre {
  id_aeronave: number;
  matricula: string;
  fabricante: string;
  modelo: string;
  capacidad_total: number;
  autonomia_km: number;
  ultimo_vuelo: string | null;
  ultimo_destino: string | null;
  ultima_llegada: string | null;
  en_origen: number;
  escala_min: number | null;
  tripulantes_cabina: number;
  libres_total: number;
}

export interface RespuestaAeronaves {
  aeronaves: AeronaveLibre[];
  flota: { flota: number; no_operativas: number; sin_autonomia: number; con_vuelo_solapado: number; en_mantenimiento: number; libres: number };
  consultas: ConsultaVista[];
}

export interface RespuestaRecursos {
  puertas: { id_puerta: number; terminal: string; codigo: string; ocupada_por: string | null }[];
  pistas: { id_pista: number; designacion: string; longitud_m: number; ocupada_por: string | null }[];
  consultas: ConsultaVista[];
}

export interface CandidatoTripulacion {
  id_empleado: number;
  nombre: string;
  apellidos: string;
  rol: Rol;
  licencia: string | null;
  n: number;
  libres: number;
}

export interface RespuestaTripulacion {
  aeronave: { id_aeronave: number; matricula: string; aerolinea_iata: string; capacidad_total: number; tripulantes_cabina: number; modelo: string };
  necesarios: Record<Rol, number>;
  candidatos: CandidatoTripulacion[];
  plantilla: Record<string, number>;
  consultas: ConsultaVista[];
}

export interface PasoSql {
  sql: string;
  ms: number;
  filas?: number;
  errno?: number;
}

export interface ResultadoCrearVuelo {
  modo: ModoEscritura;
  resultado: 'ok' | 'error';
  final: 'COMMIT' | 'ROLLBACK';
  id_vuelo: number | null;
  numero_vuelo: string | null;
  vuelo: Record<string, unknown> | null;
  tripulacion: Record<string, unknown>[];
  error: ErrorTraducido | null;
  fallo: string | null;
  insert: { texto: string; valores: unknown[]; conValores: string } | null;
  pasos: PasoSql[];
  ms: number;
}

export interface VueloGenerado {
  n: number;
  salida: string;
  llegada: string;
  resultado: 'creado' | 'omitido' | 'error';
  motivo: string | null;
  error: ErrorTraducido | null;
  id_vuelo: number | null;
  numero_vuelo: string | null;
  aeronave: { id_aeronave: number; matricula: string; modelo: string; en_origen: boolean } | null;
  puerta: { id_puerta: number; nombre: string } | null;
  pista: { id_pista: number; designacion: string } | null;
  tripulacion: { id_empleado: number; nombre: string; funcion: Funcion }[];
}

export interface ResultadoGenerar {
  modo: ModoEscritura;
  final: 'COMMIT' | 'ROLLBACK';
  aerolinea: AerolineaAsistente;
  ruta: { id_ruta: number; origen: string; destino: string; distancia_km: number };
  duracion: { minutos: number; fuente: 'historial' | 'distancia' };
  creados: number;
  vuelos: VueloGenerado[];
  consultas: ConsultaVista[];
  pasos: PasoSql[];
  ms: number;
}

export interface RespuestaCreados {
  vuelos: {
    id_vuelo: number;
    numero_vuelo: string;
    ruta: string;
    salida_prevista: string;
    llegada_prevista: string;
    estado: string;
    matricula: string;
    tripulantes: number;
  }[];
  recuentos: { vuelo: number; tripulacion_vuelo: number };
  referencia: { vuelo: number; tripulacion_vuelo: number };
  consultas: ConsultaVista[];
}

export interface ResultadoBorrarCreados {
  modo: ModoEscritura;
  resultado: 'ok' | 'error';
  final: 'COMMIT' | 'ROLLBACK';
  vuelos: number;
  tripulantes: number;
  error: ErrorTraducido | null;
  pasos: PasoSql[];
  ms: number;
}

// ---------------------------------------------------------------------------------------
// Presentación (página de inicio): /api/presentacion/*
// ---------------------------------------------------------------------------------------

export interface SalidaPanel {
  vuelo: string;
  salida_prevista: string; // UTC, 'AAAA-MM-DD HH:MM:SS'
  estado: string;
  retraso_min: number | null;
  destino_iata: string;
  destino_ciudad: string;
  puerta: string | null;
}

export interface RespuestaSalidas {
  aeropuerto: string;
  desde: string;
  zona: string | null;
  vuelos: SalidaPanel[];
  ms: number;
  desdeCache: boolean;
  sql: string;
}

export interface RespuestaMapa {
  /** [iata, ciudad, latitud, longitud, salidas, llegadas] */
  aeropuertos: [string, string, number, number, number, number][];
  /** [origen, destino, vuelos] */
  rutas: [string, string, number][];
  ms: number;
  desdeCache: boolean;
  sql: { aeropuertos: string; rutas: string };
}

export interface ItinerarioEscala {
  destino: string;
  tramos: number;
  vuelos: string[];
  duracion_min: number;
  escala: string | null;
}

export interface RespuestaEscalas {
  origen: string;
  dia: string;
  itinerarios: ItinerarioEscala[];
  ms: number;
  desdeCache: boolean;
}
