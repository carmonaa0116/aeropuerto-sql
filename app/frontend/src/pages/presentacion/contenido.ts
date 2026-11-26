/**
 * CONTENIDO DE LA PRESENTACIÓN (ruta /).
 * Todo el texto y todas las cifras fijas viven aquí, separados de los componentes,
 * para revisarlos y corregirlos de un vistazo. Cada cifra lleva su fuente:
 *   // README            -> README.md de la raíz del repo
 *   // rendimiento.md    -> docs/rendimiento.md
 *   // registro          -> doc "Proyecto aeropuerto — Registro de avance y timeline"
 *   // contexto          -> claude/contexto-proyecto-aeropuerto.md (Project)
 *   // estado-app        -> claude/estado-app-web.md (Project)
 *   // notebook c4/c8    -> salida guardada de las celdas 4 y 8 de limpieza.ipynb
 *   // reproducción      -> scripts/generar_vuelo.py ejecutado el 24-11-2026 sobre raw_data/bts_2025_08.csv
 *                           y raw_data/ruta_antes_bts.csv; da exactamente 355.006 vuelos y el mismo vuelo.csv
 *                           (salvo puerta y pista, reasignadas después por generar_puertas_sinteticas.py)
 *   // BD                -> comprobado con SQL sobre los datos cargados
 *   // en vivo: /api/... -> se lee de la app al mostrar la escena (el valor escrito aquí es solo el de respaldo)
 * Los textos visibles son cortos (≈ 40 palabras por escena); lo técnico va en `detalle`
 * y lo que se dice en voz alta, en `notas` (solo en modo presentación, tecla N).
 */

// ---------------------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------------------

/** Titular con una palabra (o frase) en cursiva de Instrument Serif. */
export interface Titular {
  antes: string;
  cursiva: string;
  despues?: string;
}

/** Dato en vivo: de dónde lo saca la app y valor de respaldo si la API no responde. */
export interface Vivo {
  api: '/api/proyecto/cifras' | '/api/calidad' | '/api/consultas' | '/api/consultas/q03' | '/api/modelo';
  campo: string; // ruta dentro de la respuesta, legible
  respaldo: number;
}

export interface Cifra {
  etiqueta: string;
  valor: number;
  decimales?: number;
  sufijo?: string;
  fuente: string;
  vivo?: Vivo;
}

export type BloqueDetalle =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'lista'; titulo?: string; items: string[] }
  | { tipo: 'tabla'; titulo?: string; cabecera: string[]; filas: string[][]; fuente: string };

/** Segundos que dura la escena en la versión de ~8 min y en la corta de ~5 min. */
export interface Tiempo {
  normal: number;
  corta: number;
}

export interface EscenaBase {
  id: string; // id del <section> y ancla (#id)
  etiqueta: string; // nombre corto en el raíl
  kicker: string;
  titular: Titular;
  lead?: string;
  notas: string[];
  detalle?: { titulo: string; bloques: BloqueDetalle[] };
  tiempo: Tiempo;
}

// ---------------------------------------------------------------------------------------
// Datos generales
// ---------------------------------------------------------------------------------------

export const AUTOR = 'Alejandro Carmona'; // README · Autor
export const REPO = 'https://github.com/carmonaa0116/aeropuerto-sql'; // README
export const LINKEDIN = 'https://www.linkedin.com/in/alejandro-carmona-rodero-03b204321'; // README · Autor
export const DURACION_OBJETIVO = { normal: '≈ 8 min', corta: '≈ 5 min' }; // 5-10 min según Alejandro (24-11)

/**
 * Descarga de la base de datos completa (botón en el hero y en "Entrar en la app").
 * El archivo es un asset de la última release de GitHub: /releases/latest/download/<archivo>
 * siempre apunta al de la release más reciente, así que al publicar una nueva no hay que tocar nada.
 * Si cambia el nombre del zip, se cambia solo `archivo`.
 */
export const DESCARGA_BD = {
  archivo: 'aeropuerto.zip',
  url: `${REPO}/releases/latest/download/aeropuerto.zip`,
  texto: 'Descargar la base de datos',
  detalle: 'Volcado completo de MySQL 8: las 21 tablas con sus datos, triggers y procedimientos',
};

// ---------------------------------------------------------------------------------------
// E0 · HERO (ya maquetado en Hero.tsx)
// ---------------------------------------------------------------------------------------

export const E0 = {
  id: 'inicio',
  etiqueta: 'Inicio',
  kicker: 'Proyecto',
  titulo: 'Aeropuerto',
  subtitulo: { antes: 'Una base de datos MySQL con', despues: 'vuelos reales' },
  vuelos: { api: '/api/proyecto/cifras', campo: 'tablas[vuelo].filas', respaldo: 355006 } as Vivo, // README
  chips: ['SQL avanzado', AUTOR, 'Ironhack · 2026'], // Ironhack 2026: presentación original
  pista: 'Desliza para despegar',
  notas: [
    'Os presento Aeropuerto: una base de datos MySQL 8 que modela un aeropuerto entero, con más de 355.000 vuelos reales de enero de 2026.', // redondeado a petición de Alejandro (cifra exacta: 355.006)
    'Os la voy a enseñar como un vuelo: de la idea a la app que la consulta en vivo.',
  ],
  tiempo: { normal: 20, corta: 15 } as Tiempo,
};

// ---------------------------------------------------------------------------------------
// E1 · QUÉ ES
// ---------------------------------------------------------------------------------------

export const E1: EscenaBase & { cifras: Cifra[]; chips: string[] } = {
  id: 'que-es',
  etiqueta: 'Qué es',
  kicker: '01 · El proyecto',
  titular: { antes: 'Un aeropuerto entero, ', cursiva: 'dentro de MySQL' },
  lead: 'Proyecto de portfolio de SQL avanzado: 21 tablas relacionadas, con datos reales donde existen y sintéticos donde no.',
  cifras: [
    { etiqueta: 'tablas', valor: 21, fuente: 'README', vivo: { api: '/api/proyecto/cifras', campo: 'estructura.tablas', respaldo: 21 } },
    { etiqueta: 'filas en total', valor: 6371753, fuente: 'suma de las 21 tablas', vivo: { api: '/api/proyecto/cifras', campo: 'totalFilas', respaldo: 6371753 } },
    { etiqueta: 'vuelos reales (BTS)', valor: 355006, fuente: 'README', vivo: { api: '/api/proyecto/cifras', campo: 'tablas[vuelo].filas', respaldo: 355006 } },
    { etiqueta: 'eventos de vuelo', valor: 1789348, fuente: 'contexto', vivo: { api: '/api/proyecto/cifras', campo: 'tablas[evento_vuelo].filas', respaldo: 1789348 } },
    { etiqueta: 'billetes', valor: 678760, fuente: 'README', vivo: { api: '/api/proyecto/cifras', campo: 'tablas[billete].filas', respaldo: 678760 } },
  ],
  chips: ['Datos reales a escala', 'Integridad en la base de datos', 'SQL analítico medido'],
  detalle: {
    titulo: 'El proyecto en cifras',
    bloques: [
      {
        tipo: 'tabla',
        cabecera: ['Pieza', 'Qué hay'],
        filas: [
          ['Motor', 'MySQL 8.0.44 (estado-app); la app detecta también MariaDB 10.11 para las pruebas'],
          ['Modelo', '21 tablas, 27 claves foráneas, 10 CHECK'],
          ['Reglas', '6 triggers que llaman a 5 procedimientos; 24/24 casos de prueba'],
          ['Consultas', '10 consultas avanzadas (Q01–Q10) en sql/04_consultas_avanzadas.sql'],
          ['ETL', 'Python (pandas, Faker es_ES, semilla 42): limpieza.ipynb + scripts/'],
          ['App', 'React + Vite + TypeScript · Express + mysql2 + zod · 124 tests (118 de la app + 6 de la presentación)'],
          ['Periodo de los vuelos', 'salidas previstas del 31-12-2025 21:40 al 01-02-2026 09:00 (UTC) — en vivo: /api/proyecto/cifras rango'],
        ],
        fuente: 'README · registro · estado-app',
      },
    ],
  },
  notas: [
    'Es mi proyecto de SQL avanzado para el portfolio, en MySQL 8.',
    'Son 21 tablas y más de seis millones de filas: vuelos reales del BTS de Estados Unidos y, alrededor, todo lo que no es público, generado con reglas.',
    'Esto que gira es un panel de salidas con vuelos reales de Atlanta del 15 de enero, leídos ahora mismo de la tabla vuelo.',
    'Quería demostrar tres cosas: trabajar con datos reales a escala, poner la integridad dentro de la base de datos y escribir SQL analítico que se pueda medir.',
  ],
  tiempo: { normal: 42, corta: 25 },
};

/**
 * Panel de salidas de E1 (letras que giran). Vuelos reales de la tabla vuelo:
 * en vivo: /api/presentacion/salidas (ATL, salidas desde el 15-01-2026 13:00 UTC = 08:00 en Atlanta).
 * Es el mismo aeropuerto y día que usa Q06 por defecto, y el mapa de 06 · Las consultas lo retoma.
 */
export const PANEL_SALIDAS = {
  titulo: 'Salidas',
  lugar: 'Atlanta (ATL) · 15 ene 2026',
  pie: 'Vuelos reales de la tabla vuelo, en vivo · hora local de Atlanta (en la base de datos se guarda en UTC) · «En hora»: salió con menos de 15 min de retraso.',
};

// ---------------------------------------------------------------------------------------
// E2 · LAS FASES DEL PROYECTO (timeline como ruta de vuelo, scrub)
// ---------------------------------------------------------------------------------------

export interface Fase {
  fecha: string;
  titulo: string;
  hecho: string;
  problema?: string; // solo si está documentado
  decision: string;
  resultado: string; // cifra
  fuente: string;
}

export const E2: EscenaBase & { fases: Fase[]; remate: string } = {
  id: 'fases',
  etiqueta: 'Fases',
  kicker: '04 · Cómo se hizo',
  titular: { antes: 'De un CREATE TABLE ', cursiva: 'a una app en vivo' },
  lead: 'Siete escalas, de la primera tabla a esta presentación.',
  fases: [
    {
      fecha: '',
      titulo: 'Diseño',
      hecho: 'Elegí el tema entre aeropuerto, hospitales y hoteles; diseñé el modelo ER y el CREATE TABLE.',
      decision: 'Aeropuerto, con las 21 tablas agrupadas en bloques.',
      resultado: '21 tablas diseñadas',
      fuente: 'registro (antes de la sesión 1) · contexto §1',
    },
    {
      fecha: '',
      titulo: 'Primeros datos',
      hecho: 'Generadores en Python y nueve catálogos limpios: pais, aeropuerto, aerolinea, clase_cabina, modelo_aeronave, terminal, ruta, pista y puerta_embarque.',
      problema: '4.738 aerolíneas de OpenFlights no tienen IATA y la columna es CHAR(2) UNIQUE NOT NULL.',
      decision: 'Se quedan las que se pueden identificar: 984 con IATA real y 261 con IATA generado desde el nombre.',
      resultado: '9 de 21 tablas con CSV limpio · 1.245 aerolíneas',
      fuente: 'registro · notebook c4',
    },
    {
      fecha: '',
      titulo: 'Carga y verificación',
      hecho: 'Los 21 CSV a MySQL con LOAD DATA y un script de verificación.',
      problema: 'ruta pierde 1.146 de 37.273 filas por FK (aeropuertos ausentes) y LOAD DATA LOCAL no avisaba: actúa como IGNORE.',
      decision: 'Eliminar esas rutas, recalcular distancia_km con Haversine (estaba a 1 km) y que la carga se detenga si pierde filas.',
      resultado: '36.127 rutas válidas · 0 fallos en unas 101 comprobaciones',
      fuente: 'registro (sesión 1)',
    },
    {
      fecha: '',
      titulo: 'Datos reales de vuelos',
      hecho: 'Cambio de fuente de vuelo, evento_vuelo con PK y FK, carpeta reorganizada y repo público.',
      problema: 'nycflights13 solo tenía 2013 y salidas de Nueva York.',
      decision: 'BTS On-Time Performance de enero de 2026 y modelo_aeronave de 15 a 33 tipos.',
      resultado: 'De 189.665 a 355.006 vuelos',
      fuente: 'registro (sesión 2) · contexto §6',
    },
    {
      fecha: '',
      titulo: 'SQL avanzado',
      hecho: 'Triggers y procedimientos, 10 consultas avanzadas, índices medidos con EXPLAIN ANALYZE y README.',
      problema: 'Q06 con dos escalas tardaba minutos.',
      decision: 'Limitar la CTE recursiva a una escala.',
      resultado: '24/24 tests · Q10 −49 % · pasos 16-32 cerrados',
      fuente: 'registro (sesión 2, incidencias) · rendimiento.md',
    },
    {
      fecha: '',
      titulo: 'App web',
      hecho: 'React + Express + mysql2 en 7 fases: consultas, ER, calidad, rendimiento, triggers, explorador, CRUD y asistente.',
      problema: 'Enseñar SQL en vivo sin abrir la base de datos a cualquier consulta.',
      decision: 'Dos usuarios (app_ro y app_rw), consultas fijas con parámetros y listas blancas.',
      resultado: '118 tests',
      fuente: 'estado-app · prompt de la app (reglas de seguridad)',
    },
    {
      fecha: '',
      titulo: 'Diseño y presentación',
      hecho: 'Rediseño "cielo, nubes y aviones" y esta presentación dentro de la propia app.',
      problema: 'El cristal desenfocado sobre nubes en movimiento bajaba a 24-37 fps en un equipo sin GPU.',
      decision: 'Calidad adaptativa: si no llega a 48 fps, quita el desenfoque.',
      resultado: 'Contraste AA en todas las páginas',
      fuente: 'estado-rediseno-ui',
    },
  ],
  remate: 'Siguiente escala: la Torre de Control Predictiva.',
  detalle: {
    titulo: 'Incidencias con más impacto (del registro)',
    bloques: [
      {
        tipo: 'tabla',
        cabecera: ['Incidencia', 'Causa', 'Solución'],
        filas: [
          ['ruta pierde 1.146 filas al cargar (error 1452)', 'Rutas a aeropuertos ausentes de aeropuerto.csv', 'corregir_ruta.py las elimina: 36.127 filas'],
          ['distancia_km = 1 en todas las rutas', 'No se calculó al generar el CSV', 'Haversine (R = 6.371 km) y precios regenerados'],
          ['distancia_km = 1 otra vez (17-11)', 'Se había perdido la corrección del 16-11', 'corregir_distancia_ruta.py con copia en raw_data/'],
          ['La carga no avisaba de filas perdidas', 'LOAD DATA LOCAL actúa como IGNORE', 'El cargador compara filas y se detiene si faltan'],
          ['97 vuelos perdidos y cancelados con fecha inválida', 'El cargador no trataba \\N como NULL', 'Ahora acepta celda vacía y \\N'],
          ['INSERT INTO billete … SELECT da error 1442', 'El trigger de overbooking hace SELECT … FOR UPDATE', 'Insertar con VALUES o LOAD DATA'],
          ['Q06 con 2 escalas tardaba minutos', 'La CTE recursiva genera demasiados itinerarios', 'Q06 limitada a 1 escala'],
        ],
        fuente: 'registro · Incidencias y soluciones',
      },
    ],
  },
  notas: [
    'El proyecto tiene siete escalas. Lo más importante pasó el 16 y el 17 de noviembre.',
    'El 16 cargué todo y descubrí que LOAD DATA perdía filas sin avisar; desde entonces la carga se detiene si falta una sola.',
    'El 17 cambié la fuente de vuelos: nycflights13 era de 2013 y solo Nueva York; con el BTS de enero de 2026 y más modelos de avión pasé de 189.665 a 355.006 vuelos.',
    'Después vinieron triggers, consultas, índices y la app que veis.',
  ],
  tiempo: { normal: 70, corta: 40 },
};

// ---------------------------------------------------------------------------------------
// 03 · DE DÓNDE SALEN LOS DATOS (constante E3; mosaico de etiquetas de equipaje)
// ---------------------------------------------------------------------------------------

export type TipoOrigen = 'real' | 'real-sintetico' | 'manual' | 'derivado' | 'sintetico';

export const TIPOS_ORIGEN: Record<TipoOrigen, string> = {
  real: 'Real',
  'real-sintetico': 'Real + sintético',
  manual: 'Manual',
  derivado: 'Derivado',
  sintetico: 'Sintético calibrado',
};

export interface TablaOrigen {
  tabla: string;
  tipo: TipoOrigen;
  fuente: string;
  generacion: string;
  filas: number; // respaldo; en vivo: /api/proyecto/cifras tablas[].filas
}

// Orden de carga (importacion.py). Fuente: registro "Qué se ha hecho, tabla por tabla" + contexto §3
export const TABLAS_ORIGEN: TablaOrigen[] = [
  { tabla: 'pais', tipo: 'real', fuente: 'OpenFlights', generacion: 'limpieza.ipynb', filas: 240 },
  { tabla: 'aeropuerto', tipo: 'real', fuente: 'OpenFlights', generacion: 'limpieza.ipynb', filas: 5906 },
  { tabla: 'aerolinea', tipo: 'real', fuente: 'OpenFlights (261 IATA generados desde el nombre)', generacion: 'limpieza.ipynb + scripts/cargar_aerolinea.py', filas: 1245 },
  { tabla: 'clase_cabina', tipo: 'manual', fuente: 'A mano (4 clases)', generacion: 'limpieza.ipynb', filas: 4 },
  { tabla: 'modelo_aeronave', tipo: 'manual', fuente: 'A mano, 33 tipos elegidos con analizar_tipos_bts.py', generacion: 'limpieza.ipynb', filas: 33 },
  { tabla: 'aeronave', tipo: 'real', fuente: 'OpenSky aircraft DB 2025-08', generacion: 'limpieza.ipynb, celda 8', filas: 24063 },
  { tabla: 'terminal', tipo: 'manual', fuente: 'Reales solo MAD y BCN; el resto, sintéticas', generacion: 'limpieza.ipynb + scripts/generar_puertas_sinteticas.py', filas: 582 },
  { tabla: 'pista', tipo: 'real', fuente: 'OurAirports', generacion: 'limpieza.ipynb', filas: 7276 },
  { tabla: 'ruta', tipo: 'real', fuente: 'OpenFlights + pares del BTS; distancias con Haversine', generacion: 'limpieza.ipynb + scripts/corregir_distancia_ruta.py', filas: 37806 },
  { tabla: 'puerta_embarque', tipo: 'real-sintetico', fuente: 'OpenStreetMap (Overpass) + puertas sintéticas sin solapes', generacion: 'limpieza.ipynb + scripts/generar_puertas_sinteticas.py', filas: 3470 },
  { tabla: 'vuelo', tipo: 'real', fuente: 'BTS On-Time Performance, enero de 2026 (puerta y pista sintéticas)', generacion: 'scripts/generar_vuelo.py', filas: 355006 },
  { tabla: 'evento_vuelo', tipo: 'derivado', fuente: 'De vuelo: salida y llegada reales; check-in, embarque y cierre por reglas', generacion: 'limpieza.ipynb, celda 10', filas: 1789348 },
  { tabla: 'empleado', tipo: 'sintetico', fuente: 'Faker es_ES', generacion: 'limpieza.ipynb, celda 11', filas: 92828 },
  { tabla: 'tripulacion_vuelo', tipo: 'sintetico', fuente: 'Reglas de descanso (60 min antes, 45 después)', generacion: 'limpieza.ipynb, celda 16', filas: 1927914 },
  { tabla: 'pasajero', tipo: 'sintetico', fuente: 'Faker es_ES', generacion: 'limpieza.ipynb, celda 13', filas: 100000 },
  { tabla: 'reserva', tipo: 'sintetico', fuente: 'Reglas calibradas', generacion: 'limpieza.ipynb, celda 14', filas: 383318 },
  { tabla: 'billete', tipo: 'sintetico', fuente: 'Muestra de 5.000 vuelos; precio según distancia', generacion: 'limpieza.ipynb, celda 14', filas: 678760 },
  { tabla: 'tarjeta_embarque', tipo: 'sintetico', fuente: 'Reglas calibradas', generacion: 'limpieza.ipynb, celda 14', filas: 583797 },
  { tabla: 'equipaje', tipo: 'sintetico', fuente: 'Reglas calibradas', generacion: 'limpieza.ipynb, celda 14', filas: 333205 },
  { tabla: 'mantenimiento', tipo: 'sintetico', fuente: 'Reglas calibradas', generacion: 'limpieza.ipynb, celda 14', filas: 4944 },
  { tabla: 'incidencia', tipo: 'sintetico', fuente: 'Reglas calibradas', generacion: 'limpieza.ipynb, celda 14', filas: 42008 },
];

export const E3: EscenaBase & { fuentesReales: { nombre: string; tablas: string }[]; sinteticos: string } = {
  id: 'datos',
  etiqueta: 'Datos',
  kicker: '03 · Los datos',
  titular: { antes: 'Real donde se puede, ', cursiva: 'sintético donde hace falta' },
  lead: 'Cada tabla lleva su etiqueta de origen. Pasa por una para ver de dónde sale y cómo se generó.',
  fuentesReales: [
    { nombre: 'OpenFlights', tablas: 'pais, aeropuerto, aerolinea, ruta' },
    { nombre: 'OurAirports', tablas: 'pista' },
    { nombre: 'OpenStreetMap (Overpass)', tablas: 'puerta_embarque' },
    { nombre: 'OpenSky aircraft DB 2025-08', tablas: 'aeronave' },
    { nombre: 'BTS On-Time Performance (transtats.bts.gov)', tablas: 'vuelo, enero de 2026' },
  ],
  sinteticos: 'Faker es_ES, semilla 42 y reglas calibradas. Billetes solo para una muestra de 5.000 vuelos.', // README · registro · generar_vuelo.py (SEED = 42)
  detalle: {
    titulo: 'Fuentes descartadas y por qué',
    bloques: [
      {
        tipo: 'tabla',
        cabecera: ['Fuente', 'Por qué no'],
        filas: [
          ['nycflights13', 'Solo 2013 y solo salidas de Nueva York'],
          ['nycflights23', 'También solo salidas de Nueva York'], // descartada según contexto §6; el motivo es del propio dataset, no de los docs
          ['OpenSky / Zenodo flightlist', 'No trae horario previsto frente a real'],
          ['AENA infovuelos 2018 (muestra de 39.102 vuelos)', 'No trae la matrícula del avión (solo el modelo)'], // raw_data/infovuelos_sample.csv: columna plane = modelo
        ],
        fuente: 'registro (sesión 2) · contexto §6',
      },
      {
        tipo: 'texto',
        texto: 'Criterio para elegir la fuente de vuelo: datos abiertos, a nivel de vuelo, con horario previsto y real y con la matrícula, para poder encadenar los vuelos de cada avión (Q03).',
      },
      {
        tipo: 'texto',
        texto: 'Detalle de aeronave (celda 8): de 616.675 aviones de OpenSky, 33.657 tienen aerolínea conocida por ICAO y 24.063 además un modelo de los 33.',
      },
    ],
  },
  notas: [
    'Siete tablas son reales: aeropuertos, aerolíneas y rutas de OpenFlights, pistas de OurAirports, aviones de OpenSky y los vuelos del BTS.',
    'Lo que no es público, como pasajeros, billetes o tripulaciones, lo generé con Faker y reglas, siempre con semilla 42 para que sea reproducible.',
    'Descarté otras fuentes porque no tenían horario previsto y real o no traían la matrícula, que necesito para seguir a cada avión.',
  ],
  tiempo: { normal: 45, corta: 25 },
};

// ---------------------------------------------------------------------------------------
// 05 · CÓMO SE LIMPIARON (constante E4; embudo + 5 tarjetas)
// ---------------------------------------------------------------------------------------

export interface PasoEmbudo {
  filtro: string;
  descartadas: number;
  quedan: number;
}

// reproducción (generar_vuelo.py, 24-11-2026): solo los filtros que descartan filas.
export const EMBUDO_INICIO = 544003; // contexto · reproducción
export const EMBUDO: PasoEmbudo[] = [
  { filtro: 'Vuelos desviados (el ENUM de estado no los admite)', descartadas: 1146, quedan: 542857 },
  { filtro: 'Sin matrícula (id_aeronave es NOT NULL)', descartadas: 4638, quedan: 538219 },
  { filtro: 'Aeropuerto que no está en aeropuerto (STT, XWA, STX, EAR)', descartadas: 1953, quedan: 536266 },
  { filtro: 'Origen sin zona horaria conocida', descartadas: 263, quedan: 536003 },
  { filtro: 'Matrícula que no está en aeronave', descartadas: 98972, quedan: 437031 },
  { filtro: 'Avión de otra aerolínea que la del vuelo', descartadas: 82025, quedan: 355006 },
];
// Filtros que no descartan nada (se muestran como etiquetas): campos obligatorios y duración > 0,
// cancelados con retrasos informados, fecha válida, hora local válida (cambio de hora),
// con ruta (antes se añaden a ruta 1.679 pares del BTS que faltaban), llegada real > salida real,
// UNIQUE (numero_vuelo, salida_prevista).
export const FILTROS_SIN_DESCARTE = [
  'Campos obligatorios',
  'Fecha válida',
  'Hora local válida',
  'Con ruta (+1.679 pares añadidos)',
  'Llegada real > salida real',
  'UNIQUE (numero_vuelo, salida_prevista)',
];
export const RUTAS_ANADIDAS_BTS = 1679; // reproducción: 36.127 + 1.679 = 37.806 rutas (cuadra con la BD)
export const REPARTO_ESTADO = { aterrizado: 75.8, retrasado: 20.1, cancelado: 4.0 }; // reproducción, %

/** Vuelo real para las mini-animaciones (BD + fila del BTS). */
export const VUELO_EJEMPLO = {
  numero: 'AA117',
  ruta: 'JFK → LAX',
  local: '14-01-2026 19:40 (Nueva York)', // BTS: FL_DATE 1/14/2026, CRS_DEP_TIME 1940
  utc: '15-01-2026 00:40 UTC', // vuelo.salida_prevista
  duracionMin: 391, // CRS_ELAPSED_TIME -> llegada_prevista 07:11 UTC
  tailNum: 'N104NN', // TAIL_NUM = aeronave.matricula, aerolínea AA en los dos lados
  distanciaKm: 3974, // ruta.distancia_km (Haversine); antes de la corrección: 1
};

export interface MetodoLimpieza {
  titulo: string;
  problema: string;
  tecnica: string[];
  resultado: string;
  antesDespues: { antes: string; despues: string }; // mini-animación
  fuente: string;
}

export const E4: EscenaBase & { metodos: MetodoLimpieza[]; pipeline: string[] } = {
  id: 'limpieza',
  etiqueta: 'Limpieza',
  kicker: '05 · La limpieza',
  titular: { antes: 'De 544.003 filas ', cursiva: 'a 355.006 vuelos limpios' },
  lead: 'Seis filtros quitan lo que no se puede cruzar con el resto del modelo. Lo que queda encaja con cada CREATE TABLE.',
  metodos: [
    {
      titulo: 'Estructura',
      problema: 'Cada fuente trae sus columnas, sus nulos y sus finales de línea.',
      tecnica: [
        'Columnas emparejadas por cabecera con el CREATE TABLE',
        'ids 1..N para AUTO_INCREMENT',
        'OpenSky con comillas simples (quotechar="\'")',
        'Finales de línea CRLF',
        'NULL como \\N en vuelo y celda vacía en el resto',
      ],
      resultado: '21 CSV que cargan sin avisos',
      antesDespues: { antes: 'salida_real = \\N', despues: 'salida_real = NULL' },
      fuente: 'contexto §4 · registro (convenciones)',
    },
    {
      titulo: 'Tiempo',
      problema: 'El BTS da la hora local de cada aeropuerto y la base de datos guarda UTC.',
      tecnica: [
        'Hora local → UTC con la zona horaria del aeropuerto de origen',
        'llegada_prevista = salida_prevista + CRS_ELAPSED_TIME',
        'Reales = prevista + DEP_DELAY / ARR_DELAY',
        'Estado: cancelado, retrasado (≥ 15 min) o aterrizado',
        'Desviados excluidos',
      ],
      resultado: '75,8 % aterrizados · 20,1 % retrasados · 4,0 % cancelados',
      antesDespues: { antes: '19:40 en Nueva York', despues: '00:40 UTC del día siguiente' },
      fuente: 'contexto §4 · generar_vuelo.py · reproducción',
    },
    {
      titulo: 'Cruce de claves',
      problema: 'Los vuelos hablan en códigos IATA y matrículas; el modelo, en ids.',
      tecnica: [
        'IATA → id_aeropuerto',
        '(origen, destino) → id_ruta, añadiendo los 1.679 pares que faltaban',
        'TAIL_NUM → matrícula de aeronave',
        'Aerolínea por IATA y la misma que la del avión',
        'Avión → aerolínea por ICAO, porque 261 IATA son generados',
        'typecode → modelo (33 tipos elegidos con analizar_tipos_bts.py)',
      ],
      resultado: 'De 189.665 a 355.006 vuelos al pasar de 15 a 33 modelos',
      antesDespues: { antes: 'TAIL_NUM N104NN', despues: 'aeronave N104NN · Airbus A321-200 · American Airlines' }, // BD
      fuente: 'generar_vuelo.py · notebook c4 y c8 · registro',
    },
    {
      titulo: 'Integridad y corrección',
      problema: 'Rutas hacia aeropuertos que no existen y distancias a 1 km.',
      tecnica: [
        '1.146 rutas a aeropuertos inexistentes eliminadas',
        'distancia_km con Haversine (R = 6.371 km) y precios regenerados',
        'Filas basura de aerolinea conservadas: decisión documentada',
      ],
      resultado: '36.127 rutas válidas + 1.679 del BTS = 37.806',
      antesDespues: { antes: 'JFK → LAX: 1 km', despues: 'JFK → LAX: 3.974 km' },
      fuente: 'registro (sesiones 1 y 2) · contexto §6 · reproducción',
    },
    {
      titulo: 'Sintéticos con reglas y verificación',
      problema: 'Los datos inventados tienen que cumplir las mismas reglas que los reales.',
      tecnica: [
        'Puertas sin solapes: 45 min antes y 10 después',
        'Tripulación con descanso: 60 min antes y 45 después',
        'Órdenes de mantenimiento coherentes',
        'Carga en orden de FK que se detiene si pierde filas (LOAD DATA LOCAL actúa como IGNORE)',
        'verificar_aeropuerto.sql: comprobaciones en 11 secciones',
      ],
      resultado: '0 FALLO en la verificación',
      antesDespues: { antes: 'dos vuelos en la misma puerta a la vez', despues: 'uno solo, con 45 min antes y 10 después libres' },
      fuente: 'contexto §4 · registro · generar_puertas_sinteticas.py',
    },
  ],
  pipeline: [
    'limpieza.ipynb (catálogos)',
    'celda 8 · aeronave',
    'generar_vuelo.py',
    'generar_puertas_sinteticas.py',
    'corregir_distancia_ruta.py',
    'celdas 10, 11, 16 y 14',
    '00_quitar_triggers.sql',
    'importacion.py --reiniciar',
    'verificar_aeropuerto.sql',
    'triggers 01 a 03',
  ], // contexto §4 "Pipeline en orden"
  detalle: {
    titulo: 'El embudo completo y cómo se reproduce',
    bloques: [
      {
        tipo: 'texto',
        texto: 'Cifras obtenidas al volver a ejecutar scripts/generar_vuelo.py el 24-11-2026 sobre raw_data/bts_2025_08.csv y raw_data/ruta_antes_bts.csv, en una copia: da exactamente 355.006 vuelos y el mismo vuelo.csv (ids, rutas, aviones, horas y estado). Solo cambian puerta y pista, que se asignaron después.',
      },
      {
        tipo: 'tabla',
        cabecera: ['Filtro', 'Descartadas', 'Quedan'],
        filas: [
          ['Filas brutas del BTS (enero de 2026)', '—', '544.003'],
          ['Desviados', '1.146', '542.857'],
          ['Sin matrícula', '4.638', '538.219'],
          ['Aeropuerto ausente (STT, XWA, STX, EAR)', '1.953', '536.266'],
          ['Sin zona horaria', '263', '536.003'],
          ['Matrícula ausente en aeronave', '98.972', '437.031'],
          ['Avión de otra aerolínea', '82.025', '355.006'],
        ],
        fuente: 'reproducción',
      },
      {
        tipo: 'texto',
        texto: 'Ojo con una coincidencia: los vuelos desviados (1.146) y las rutas eliminadas el 16-11 (1.146) suman lo mismo, pero son cosas distintas.',
      },
    ],
  },
  notas: [
    'Del BTS bajé 544.003 filas y quedaron 355.006, el 65 %.',
    'Casi todo lo que se pierde es por cruzar con los aviones: 99.000 vuelos tienen una matrícula que no está en OpenSky y 82.000 los opera un avión de otra aerolínea.',
    'La limpieza fue de cinco tipos: estructura, tiempo, cruce de claves, integridad y sintéticos con reglas. Por ejemplo, este AA117 salió a las 19:40 en Nueva York y en la base de datos está a las 00:40 UTC.',
    'Todo se puede reproducir: lo volví a ejecutar y da exactamente los mismos vuelos.',
  ],
  tiempo: { normal: 55, corta: 35 },
};

// ---------------------------------------------------------------------------------------
// 02 · MODELO ER (constante E5; el diagrama de /modelo, con las FK reales de /api/modelo)
// ---------------------------------------------------------------------------------------

/** Los 7 bloques del backend (services/tablas.ts), con el valor de ?bloque= para /modelo. */
export const BLOQUES_ER: { bloque: string; param: string; tablas: string[] }[] = [
  { bloque: 'Catálogos', param: 'catalogos', tablas: ['pais', 'aeropuerto', 'aerolinea', 'modelo_aeronave', 'aeronave', 'clase_cabina'] },
  { bloque: 'Infraestructura', param: 'infraestructura', tablas: ['terminal', 'puerta_embarque', 'pista'] },
  { bloque: 'Operaciones', param: 'operaciones', tablas: ['ruta', 'vuelo', 'evento_vuelo'] },
  { bloque: 'Personal', param: 'personal', tablas: ['empleado', 'tripulacion_vuelo'] },
  { bloque: 'Ventas', param: 'ventas', tablas: ['pasajero', 'reserva', 'billete', 'tarjeta_embarque', 'equipaje'] },
  { bloque: 'Mantenimiento', param: 'mantenimiento', tablas: ['mantenimiento'] },
  { bloque: 'Incidencias', param: 'incidencias', tablas: ['incidencia'] },
];

export const E5: EscenaBase & { cifras: Cifra[]; decisiones: { titulo: string; texto: string }[]; cta: string } = {
  id: 'modelo',
  etiqueta: 'Modelo',
  kicker: '02 · Modelo ER',
  titular: { antes: '21 tablas en ', cursiva: 'siete bloques' },
  lead: 'Dibujado en vivo con las claves foráneas reales de INFORMATION_SCHEMA. Pulsa una tabla para ver con cuáles se relaciona.',
  cifras: [
    { etiqueta: 'claves foráneas', valor: 27, fuente: 'README', vivo: { api: '/api/modelo', campo: 'resumen.clavesForaneas', respaldo: 27 } },
    { etiqueta: 'CHECK', valor: 10, fuente: 'README', vivo: { api: '/api/modelo', campo: 'resumen.checks', respaldo: 10 } },
  ],
  decisiones: [
    { titulo: 'vuelo, en el centro', texto: 'Une ruta, aeronave y la puerta y la pista del aeropuerto de origen.' },
    { titulo: 'ruta', texto: 'UNIQUE (origen, destino) y CHECK origen <> destino.' },
    { titulo: 'billete', texto: 'UNIQUE (vuelo, asiento) y UNIQUE (vuelo, pasajero).' },
    { titulo: 'evento_vuelo sin partición', texto: 'En MySQL una tabla particionada no admite claves foráneas: se prefirió la FK a vuelo.' }, // manual de MySQL 8 · contexto §2
    { titulo: 'lat/lon en FLOAT', texto: 'Decisión intencionada, distinta del ER original.' },
    { titulo: 'Reglas temporales en triggers', texto: 'MySQL no tiene EXCLUDE para prohibir solapes.' },
  ], // contexto §2 · registro
  cta: 'Explorar el modelo ER',
  detalle: {
    titulo: 'Bloques y tablas',
    bloques: [
      {
        tipo: 'tabla',
        cabecera: ['Bloque', 'Tablas'],
        filas: [
          ['Catálogos', 'pais, aeropuerto, aerolinea, modelo_aeronave, aeronave, clase_cabina'],
          ['Infraestructura', 'terminal, puerta_embarque, pista'],
          ['Operaciones', 'ruta, vuelo, evento_vuelo'],
          ['Personal', 'empleado, tripulacion_vuelo'],
          ['Ventas', 'pasajero, reserva, billete, tarjeta_embarque, equipaje'],
          ['Mantenimiento', 'mantenimiento'],
          ['Incidencias', 'incidencia'],
        ],
        fuente: 'backend services/tablas.ts',
      },
      { tipo: 'texto', texto: 'Las claves foráneas se leen de INFORMATION_SCHEMA.KEY_COLUMN_USAGE (el mismo endpoint que la página del modelo ER).' },
    ],
  },
  notas: [
    'El modelo tiene 21 tablas en siete bloques, con 27 claves foráneas y 10 CHECK.',
    'vuelo es el centro: une ruta, avión, puerta y pista.',
    'Dos decisiones que me preguntan a menudo: evento_vuelo no está particionada porque en MySQL una tabla particionada no admite claves foráneas, y las reglas de solapes van en triggers porque MySQL no tiene EXCLUDE.',
  ],
  tiempo: { normal: 50, corta: 35 },
};

// ---------------------------------------------------------------------------------------
// E6 · INTEGRIDAD
// ---------------------------------------------------------------------------------------

export interface Regla {
  titulo: string;
  regla: string;
  ventana: { antesMin: number; despuesMin: number; etiqueta: string } | null; // para el mini-diagrama de solape
  procedimiento: string;
}

export const E6: EscenaBase & { reglas: Regla[]; tests: { ok: number; total: number }; ctas: { a: string; texto: string }[] } = {
  id: 'integridad',
  etiqueta: 'Integridad',
  kicker: '07 · Integridad',
  titular: { antes: 'Las reglas viven ', cursiva: 'en la base de datos' },
  lead: 'Seis triggers llaman a cinco procedimientos. Si un dato rompe una regla, MySQL lo rechaza, venga de donde venga.',
  reglas: [
    {
      titulo: 'Puerta y pista',
      regla: 'Una puerta está ocupada de 45 min antes de la salida a 10 min después; dos salidas de la misma pista, al menos a 2 min.',
      ventana: { antesMin: 45, despuesMin: 10, etiqueta: 'puerta' },
      procedimiento: 'sp_validar_puerta · sp_validar_pista',
    },
    {
      titulo: 'Aeronave',
      regla: 'Sin dos vuelos a la vez (tocarse vale) y sin orden de mantenimiento abierta.',
      ventana: { antesMin: 0, despuesMin: 0, etiqueta: 'avión' },
      procedimiento: 'sp_validar_aeronave',
    },
    {
      titulo: 'Billete',
      regla: 'Sin overbooking: bloquea el vuelo con SELECT … FOR UPDATE y cuenta los no cancelados. No se vende en un vuelo cancelado.',
      ventana: null,
      procedimiento: 'sp_validar_billete',
    },
    {
      titulo: 'Tripulación',
      regla: 'Ocupa de 60 min antes de la salida a 45 min después de la llegada, sin solapes.',
      ventana: { antesMin: 60, despuesMin: 45, etiqueta: 'tripulante' },
      procedimiento: 'sp_validar_descanso',
    },
  ], // contexto §2
  tests: { ok: 24, total: 24 }, // README · registro (CALL sp_test_triggers())
  ctas: [
    { a: '/triggers', texto: 'Probar los triggers en vivo' },
    { a: '/calidad', texto: 'Ver la verificación' },
  ],
  detalle: {
    titulo: 'Cómo se prueba',
    bloques: [
      {
        tipo: 'lista',
        items: [
          'sql/99_tests_triggers.sql: CALL sp_test_triggers() prueba 24 casos con datos marcados (códigos con #, matrículas TEST-*) y lo deshace todo con ROLLBACK.',
          'La página de triggers ejecuta cada regla contra tu base de datos dentro de una transacción con ROLLBACK y enseña el error real (SIGNAL 45000, errno 1644) y el COUNT(*) antes y después.',
          'Los vuelos cancelados no ocupan nada. En UPDATE solo se valida lo que cambia.',
          'Limitación: INSERT INTO billete … SELECT … FROM vuelo da error 1442 por el FOR UPDATE; se inserta con VALUES o LOAD DATA.',
          'Los triggers validan datos nuevos: los ~820 solapes de horas reales del BTS siguen en los datos históricos.',
        ],
      },
    ],
  },
  notas: [
    'Las reglas del negocio no están en la app: están en MySQL, en triggers que llaman a procedimientos.',
    'Puertas, pistas, aviones, overbooking y descanso de tripulación. El overbooking bloquea la fila del vuelo con FOR UPDATE para que dos ventas a la vez no se cuelen.',
    'Tengo 24 casos de prueba que pasan todos, y la verificación de calidad da cero fallos.',
  ],
  tiempo: { normal: 45, corta: 30 },
};

// ---------------------------------------------------------------------------------------
// E7 · CONSULTAS (mapa de ruta Q01-Q10, sticky)
// ---------------------------------------------------------------------------------------

export interface Escala {
  id: string; // ruta /consultas/:id
  numero: string;
  corto: string;
  tecnica: string;
}

// Títulos completos y técnicas en vivo: /api/consultas. Aquí, el título corto y la etiqueta de técnica.
export const ESCALAS: Escala[] = [
  { id: 'q01', numero: 'Q01', corto: 'Puntualidad por aerolínea', tecnica: 'RANK · AVG OVER' },
  { id: 'q02', numero: 'Q02', corto: 'Cuartiles de retraso por aeropuerto', tecnica: 'NTILE' },
  { id: 'q03', numero: 'Q03', corto: 'Retrasos en cascada', tecnica: 'LAG' },
  { id: 'q04', numero: 'Q04', corto: 'Media móvil de 7 días', tecnica: 'CTE recursiva · ventana de filas' },
  { id: 'q05', numero: 'Q05', corto: 'Rachas de días malos', tecnica: 'Gaps & islands' },
  { id: 'q06', numero: 'Q06', corto: 'Conexiones con una escala', tecnica: 'CTE recursiva' },
  { id: 'q07', numero: 'Q07', corto: 'Utilización frente a mantenimiento', tecnica: 'CTE agregadas · LEFT JOIN' },
  { id: 'q08', numero: 'Q08', corto: 'Ingresos por aerolínea y clase', tecnica: 'WITH ROLLUP' },
  { id: 'q09', numero: 'Q09', corto: 'Mejor y peor ocupación', tecnica: 'Subconsulta correlacionada' },
  { id: 'q10', numero: 'Q10', corto: 'Pasajeros frecuentes sin cancelaciones', tecnica: 'NOT EXISTS' },
];

/** Vistas del mapa de rutas de E7. Las de consulta leen /api/consultas/:id con sus valores por defecto. */
export interface VistaMapa {
  id: 'red' | 'q02' | 'q05' | 'q06';
  pestana: string;
  consulta?: string; // id de la consulta (/consultas/:id)
  pregunta: string; // sql/04_consultas_avanzadas.sql (resumida)
  tecnica: string;
  lectura: string; // cómo leer el mapa
}

export const VISTAS_MAPA: VistaMapa[] = [
  {
    id: 'red',
    pestana: 'La red',
    pregunta: '¿Entre qué aeropuertos hay vuelos en enero de 2026?',
    tecnica: 'GROUP BY ruta sobre vuelo',
    lectura: 'Cada arco es una ruta con vuelos; cuanto más marcado, más vuelos. Los puntos son aeropuertos, por tamaño de salidas.',
  }, // en vivo: /api/presentacion/mapa
  {
    id: 'q02',
    pestana: 'Q02 · Cuartiles',
    consulta: 'q02',
    pregunta: '¿Qué aeropuertos grandes (≥ 3.000 salidas) están en el peor cuartil de retraso medio de salida?',
    tecnica: 'NTILE(4)',
    lectura: 'Color por cuartil: naranja, el cuartil con más retraso medio; azul oscuro, el más puntual.',
  }, // sql/04 · Q02
  {
    id: 'q05',
    pestana: 'Q05 · Rachas',
    consulta: 'q05',
    pregunta: '¿Qué aeropuertos encadenaron más días seguidos con un retraso medio de salida de más de 20 min?',
    tecnica: 'Gaps and islands',
    lectura: 'El anillo crece con los días seguidos de la racha.',
  }, // sql/04 · Q05
  {
    id: 'q06',
    pestana: 'Q06 · Escalas',
    consulta: 'q06',
    pregunta: '¿Adónde se llega desde Atlanta el 15-01-2026 enlazando dos vuelos, con una conexión de 60 min a 4 h?',
    tecnica: 'CTE recursiva',
    lectura: 'Atlanta → escala → destino: el itinerario que llega antes a cada uno de los 25 destinos.',
  }, // sql/04 · Q06
];

export const E7: EscenaBase & { destacado: { id: string; texto: string; pct: Vivo }; cta: string; fueraDelMapa: string } = {
  id: 'consultas',
  etiqueta: 'Consultas',
  kicker: '06 · Las consultas',
  titular: { antes: 'Diez consultas ', cursiva: 'que cuentan algo' },
  lead: 'Cada una responde una pregunta con una técnica distinta. Las que tienen geografía, sobre el mapa; todas, en vivo.',
  destacado: {
    id: 'q03',
    texto: 'de los vuelos que salen con 15 min o más de retraso venían de una llegada tardía del mismo avión.',
    pct: { api: '/api/consultas/q03', campo: 'filas[0].pct_cascada', respaldo: 50 }, // README "≈ 50 %"; en MariaDB 50,1
  },
  cta: 'Ver las 10 consultas',
  fueraDelMapa: 'Fuera del mapa quedan Puerto Rico, Guam y las Marianas del Norte (el 1,6 % de los vuelos).', // BD: 5.728 de 355.006 vuelos salen o llegan allí
  detalle: {
    titulo: 'Qué responde cada consulta',
    bloques: [
      {
        tipo: 'lista',
        items: [
          'Q01 · ¿Qué aerolíneas son más puntuales y cuánto se separan de la media? (CTE, RANK, AVG OVER)',
          'Q02 · ¿Qué aeropuertos grandes están en el peor cuartil de retraso? (NTILE)',
          'Q03 · ¿Cuántos retrasos vienen de que el mismo avión llegó tarde antes? (LAG por aeronave)',
          'Q04 · ¿Cómo evoluciona la puntualidad día a día? (calendario con CTE recursiva y media móvil de 7 días)',
          'Q05 · ¿Qué aeropuertos encadenan días malos seguidos? (gaps and islands con ROW_NUMBER)',
          'Q06 · ¿Adónde se llega desde un aeropuerto en un día, con una escala? (CTE recursiva limitada a 1 escala)',
          'Q07 · ¿Qué aviones vuelan mucho y cuáles pasan tiempo en mantenimiento? (CTE agregadas por separado)',
          'Q08 · ¿Cuánto ingresa cada aerolínea por clase, con subtotales? (WITH ROLLUP)',
          'Q09 · ¿Qué vuelos tienen mejor y peor ocupación frente a su ruta? (subconsulta correlacionada, AVG OVER)',
          'Q10 · ¿Quién vuela mucho y nunca cancela? (NOT EXISTS, HAVING)',
        ],
      },
      {
        tipo: 'texto',
        texto: 'El mapa se dibuja con dos consultas sobre vuelo agrupadas por ruta y por aeropuerto (/api/presentacion/mapa). Q02 y Q05 se leen de /api/consultas con sus valores por defecto; Q06 sale de la misma ejecución que /consultas/q06, y luego se busca cada número de vuelo para saber en qué aeropuerto se hace la escala.',
      },
    ],
  },
  notas: [
    'Diez consultas, cada una con una técnica distinta: rankings, cuartiles, LAG, medias móviles con un calendario recursivo, gaps and islands, una CTE recursiva de conexiones, ROLLUP y NOT EXISTS. Las que tienen geografía las pongo sobre el mapa de las 4.308 rutas con vuelos.',
    'Encima de la red van los cuartiles de retraso con NTILE, las rachas de días malos con gaps and islands y, desde el Atlanta del panel de antes, adónde se llega con una escala usando una CTE recursiva.',
    'La que más me gusta es la Q03: la mitad de los vuelos que salen con retraso venían de un avión que llegó tarde antes. Es el efecto cascada.',
    'Cada una tiene su página con la gráfica, la tabla, el tiempo y el SQL exacto.',
  ],
  tiempo: { normal: 75, corta: 45 },
};

// ---------------------------------------------------------------------------------------
// E8 · RENDIMIENTO
// ---------------------------------------------------------------------------------------

export const E8: EscenaBase & {
  barras: { etiqueta: string; ms: number }[];
  mejora: number;
  nota: string;
  indices: { nombre: string; para: string }[];
  descartados: { nombre: string; motivo: string }[];
} = {
  id: 'rendimiento',
  etiqueta: 'Rendimiento',
  kicker: '08 · Rendimiento',
  titular: { antes: 'Índices ', cursiva: 'medidos', despues: ', no supuestos' },
  lead: 'Cada índice se justificó con EXPLAIN ANALYZE antes y después.',
  barras: [
    { etiqueta: 'Q10 · sin índice nuevo', ms: 1932 },
    { etiqueta: 'Q10 · con idx_billete_pasajero_estado', ms: 988 },
  ], // rendimiento.md · MySQL 8
  mejora: -49, // rendimiento.md
  nota: 'MySQL 8.0.44. El «antes» pudo ser una primera ejecución en frío.', // contexto §5
  indices: [
    { nombre: 'billete (id_vuelo, estado)', para: 'Q09: el COUNT se resuelve solo en el índice (2,33 → 1,14 s en MariaDB)' },
    { nombre: 'billete (id_pasajero, estado, id_vuelo, precio)', para: 'Q10: índice que cubre la consulta y el NOT EXISTS' },
  ], // rendimiento.md
  descartados: [
    { nombre: 'vuelo (id_ruta, salida_prevista, estado)', motivo: 'Q06: 7,8 → 7,9 s, sin mejora' },
    { nombre: 'vuelo (estado, id_aeronave)', motivo: 'Q01 y Q07: dentro del ruido y con coste de escritura' },
  ], // rendimiento.md
  detalle: {
    titulo: 'Metodología',
    bloques: [
      {
        tipo: 'lista',
        items: [
          'Mejor de 3 ejecuciones con caché caliente y revisión del plan (filas leídas y método de acceso).',
          'Planes detallados en MariaDB 10.11; tiempos de Q10 antes y después y de Q09 después repetidos en MySQL 8.0.44 (buffer pool de 128 MB).',
          'Q10 en MariaDB: 0,78 → 0,45 s (−42 %). En MySQL 8: 1.932 → 988 ms (−49 %).',
          'Coste: billete es la tabla con más escrituras; los índices se crean después de LOAD DATA.',
          'Con la CTE de Q06 sin límite (2 escalas) la consulta tardaba ~1,5 min y con un índice extra empeoró a ~5 min: un índice no es gratis.',
        ],
      },
    ],
  },
  notas: [
    'No añadí índices por intuición: medí antes y después con EXPLAIN ANALYZE.',
    'Q10 bajó de casi dos segundos a menos de uno en MySQL 8, un 49 % menos; con la salvedad de que la primera medida pudo ser en frío.',
    'Y también enseño los que descarté, porque no mejoraban y cuestan en cada escritura.',
  ],
  tiempo: { normal: 30, corta: 20 },
};

// ---------------------------------------------------------------------------------------
// E9 · CALIDAD Y LÍMITES
// ---------------------------------------------------------------------------------------

export const E9: EscenaBase & { verificacion: Vivo[]; limites: string[] } = {
  id: 'calidad',
  etiqueta: 'Calidad',
  kicker: '09 · Calidad y límites',
  titular: { antes: 'Lo que ', cursiva: 'no', despues: ' es perfecto, y por qué' },
  lead: 'La verificación se ejecuta sobre los datos cargados. Los límites están medidos y documentados.',
  verificacion: [
    { api: '/api/calidad', campo: 'total', respaldo: 113 }, // registro: 113 en MySQL 8
    { api: '/api/calidad', campo: 'resumen.OK', respaldo: 91 },
    { api: '/api/calidad', campo: 'resumen.INFO', respaldo: 21 },
    { api: '/api/calidad', campo: 'resumen.REVISAR', respaldo: 1 },
    { api: '/api/calidad', campo: 'resumen.FALLO', respaldo: 0 },
  ],
  limites: [
    'Solo sobrevive el 65 % de las filas del BTS', // README
    'Hay vuelos de 8 aerolíneas de EE. UU.', // README · BD
    'Solo el 16,8 % de los aviones tiene algún vuelo', // contexto · BD: 4.036 de 24.063
    'Puerta y pista de cada vuelo son sintéticas', // README
    'Billetes solo para 5.000 vuelos', // README
    '~820 pares de vuelos del mismo avión se solapan con horas reales', // README · registro
    'Todas las horas están en UTC', // README
  ],
  detalle: {
    titulo: 'El único REVISAR',
    bloques: [
      {
        tipo: 'texto',
        texto: '«Misma aeronave en dos vuelos solapados (horas reales)»: unos 820 pares. Es ruido de los datos reales del BTS (cambios de avión, retrasos). Se acepta y se documenta; los triggers impiden que entren solapes nuevos.',
      },
      { tipo: 'texto', texto: 'La lista de limitaciones completa sale del README (en vivo: /api/calidad limitaciones).' },
    ],
  },
  notas: [
    'No todo es perfecto y prefiero decirlo yo.',
    'Me quedo con el 65 % de los vuelos, de 8 aerolíneas; la puerta y la pista son sintéticas y los billetes solo existen para 5.000 vuelos.',
    'La verificación da cero fallos y un único aviso: unos 820 solapes que vienen así en los datos reales.',
  ],
  tiempo: { normal: 35, corta: 20 },
};

// ---------------------------------------------------------------------------------------
// E10 · LA APP Y EL SIGUIENTE PASO
// ---------------------------------------------------------------------------------------

export const E10: EscenaBase & { accesos: { a: string; titulo: string; demuestra: string }[]; app: string[]; siguiente: { titulo: string; puntos: string[] } } = {
  id: 'app',
  etiqueta: 'La app',
  kicker: '10 · La app',
  titular: { antes: 'Todo esto, ', cursiva: 'en vivo' },
  lead: 'Cada pantalla enseña el SQL que ejecuta y cuánto tarda.',
  accesos: [
    { a: '/consultas', titulo: 'Consultas', demuestra: 'Q01–Q10 con gráfica, tabla, tiempo y SQL' },
    { a: '/modelo', titulo: 'Modelo ER', demuestra: 'Diagrama en vivo desde INFORMATION_SCHEMA' },
    { a: '/triggers', titulo: 'Triggers', demuestra: 'Cada regla rechaza su caso, con ROLLBACK' },
    { a: '/rendimiento', titulo: 'Rendimiento', demuestra: 'EXPLAIN ANALYZE en vivo de Q09 y Q10' },
    { a: '/calidad', titulo: 'Calidad', demuestra: 'Resultados de verificar_aeropuerto.sql' },
    { a: '/explorador', titulo: 'Explorador', demuestra: 'Las 21 tablas con filtros, orden y paginación por clave' },
    { a: '/crud', titulo: 'CRUD', demuestra: 'Simular con ROLLBACK o confirmar con COMMIT' },
    { a: '/asistente', titulo: 'Asistente', demuestra: 'Crear un vuelo paso a paso con NOT EXISTS' },
    { a: '/readme', titulo: 'README', demuestra: 'El texto completo del repositorio' },
  ],
  app: [
    'React + Vite + TypeScript · Express + mysql2 + zod',
    '124 tests de la API',
    'app_ro solo lee; app_rw solo escribe en las tablas del CRUD y del asistente',
    'Nunca SQL libre: consultas fijas, parámetros y listas blancas',
  ], // estado-app · prompt de la app
  siguiente: {
    titulo: 'Siguiente paso: Torre de Control Predictiva',
    puntos: [
      'Variables de retraso en cascada calculadas en SQL',
      'Modelo de ML encadenado por matrícula (Q03 ya mide el efecto)',
      'Grafo de conexiones a partir de Q06',
      'Panel de disrupciones (IROPs)',
    ], // contexto §5 "Por hacer"
  },
  notas: [
    'Todo lo que os he contado se puede tocar en la app: cada pantalla enseña su SQL y su tiempo.',
    'La app usa dos usuarios de MySQL con permisos mínimos y nunca ejecuta SQL libre.',
    'El siguiente paso es una torre de control que prediga retrasos en cascada a partir de lo que ya mide la Q03.',
  ],
  tiempo: { normal: 25, corta: 10 },
};

// ---------------------------------------------------------------------------------------
// E11 · CIERRE (aterrizaje)
// ---------------------------------------------------------------------------------------

export const E11 = {
  id: 'cierre',
  etiqueta: 'Cierre',
  kicker: 'Fin del trayecto',
  titular: { antes: 'Gracias. ', cursiva: '¿Preguntas?' } as Titular,
  enlaces: [
    { a: REPO, texto: 'GitHub', detalle: 'github.com/carmonaa0116/aeropuerto-sql', externo: true },
    { a: LINKEDIN, texto: 'LinkedIn', detalle: 'Alejandro Carmona Rodero', externo: true },
    { a: '/readme', texto: 'README', detalle: 'El proyecto por escrito', externo: false },
  ],
  notas: ['Y aterrizamos. Muchas gracias; si tenéis alguna pregunta, encantado.'],
  tiempo: { normal: 10, corta: 5 } as Tiempo,
};

/**
 * Orden de las escenas (raíl, anclas, modo presentación y guion).
 * Orden desde el 26-11: 01 proyecto (E1), 02 modelo ER (E5), 03 datos (E3), 04 cómo se hizo (E2),
 * 05 limpieza (E4), 06 las consultas (E7, con el mapa) y "Entrar en la app" (E10 + E11).
 * E6, E8 y E9 están escritas pero todavía no se muestran en la página.
 * Los nombres de las constantes no cambian.
 */
export const ESCENAS = [E0, E1, E5, E3, E2, E4, E7, E6, E8, E9, E10, E11] as const;

/** Escenas que se ven hoy en la página, en orden (el guion se genera con estas). */
export const ESCENAS_EN_PAGINA = [E0, E1, E5, E3, E2, E4, E7, E10, E11] as const;
