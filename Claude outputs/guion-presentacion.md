# Guion de la presentación · Aeropuerto (ruta `/`)

Duración: **8:05** en la versión normal y **5:05** en la corta (objetivo 5–10 min; preguntas cortas o ninguna).
Generado desde `app/frontend/src/pages/presentacion/contenido.ts`: si cambias algo, se cambia allí.

Leyenda de fuentes: **en vivo** = la app lo lee de la base de datos al mostrar la escena · **reproducción** = `generar_vuelo.py` ejecutado otra vez el 24-11 sobre los datos brutos (da exactamente 355.006 vuelos) · **notebook c4/c8** = salida guardada de esas celdas de `limpieza.ipynb` · **BD** = comprobado con SQL.

## Tiempos

| # | Escena | Normal | Corta | Acumulado (normal) |
|---|---|---|---|---|
| E0 | Inicio | 0:20 | 0:15 | 0:20 |
| E1 | Qué es | 0:35 | 0:25 | 0:55 |
| E2 | Fases | 1:10 | 0:40 | 2:05 |
| E3 | Datos | 0:45 | 0:25 | 2:50 |
| E4 | Limpieza | 0:55 | 0:35 | 3:45 |
| E5 | Modelo | 0:50 | 0:35 | 4:35 |
| E6 | Integridad | 0:45 | 0:30 | 5:20 |
| E7 | Consultas | 1:05 | 0:45 | 6:25 |
| E8 | Rendimiento | 0:30 | 0:20 | 6:55 |
| E9 | Calidad | 0:35 | 0:20 | 7:30 |
| E10 | La app | 0:25 | 0:10 | 7:55 |
| E11 | Cierre | 0:10 | 0:05 | 8:05 |
| | **Total** | **8:05** | **5:05** | |

En la versión corta se dicen solo las notas marcadas con ★ (la primera de cada escena y la frase clave).

---

## E0 · Hero · `#inicio` · 0:20

**En pantalla:** kicker «Proyecto» · título «Aeropuerto» · «Una base de datos MySQL con **355.006** vuelos reales» (vuelos **en vivo**) · chips: SQL avanzado · Alejandro Carmona · Ironhack · 2026 · «Desliza para despegar».

**Notas del ponente**
- ★ Os presento Aeropuerto: una base de datos MySQL 8 que modela un aeropuerto entero, con 355.006 vuelos reales de enero de 2026.
- Os la voy a enseñar como un vuelo: de la idea a la app que la consulta en vivo.

---

## E1 · Qué es · `#que-es` · 0:35 (corta 0:25)

**Kicker:** 01 · El proyecto  
**Titular:** Un aeropuerto entero, *dentro de MySQL*  
**Entradilla:** Proyecto de portfolio de SQL avanzado: 21 tablas relacionadas, con datos reales donde existen y sintéticos donde no.  
*Palabras visibles (titular + entradilla): 24*

**Contadores (en vivo, `/api/proyecto/cifras`):**
- 21 tablas — respaldo: README
- 6.371.753 filas en total — respaldo: suma de las 21 tablas
- 355.006 vuelos reales (BTS) — respaldo: README
- 1.789.348 eventos de vuelo — respaldo: contexto
- 678.760 billetes — respaldo: README

**Chips:** Datos reales a escala · Integridad en la base de datos · SQL analítico medido

<details><summary><b>Ver detalle:</b> El proyecto en cifras</summary>

| Pieza | Qué hay |
|---|---|
| Motor | MySQL 8.0.44 (estado-app); la app detecta también MariaDB 10.11 para las pruebas |
| Modelo | 21 tablas, 27 claves foráneas, 10 CHECK |
| Reglas | 6 triggers que llaman a 5 procedimientos; 24/24 casos de prueba |
| Consultas | 10 consultas avanzadas (Q01–Q10) en sql/04_consultas_avanzadas.sql |
| ETL | Python (pandas, Faker es_ES, semilla 42): limpieza.ipynb + scripts/ |
| App | React + Vite + TypeScript · Express + mysql2 + zod · 118 tests |
| Periodo de los vuelos | salidas previstas del 31-12-2025 21:40 al 01-02-2026 09:00 (UTC) — en vivo: /api/proyecto/cifras rango |

*Fuente: README · registro · estado-app*

</details>

**Notas del ponente**
- ★ Es mi proyecto de SQL avanzado para el portfolio, en MySQL 8.
- Son 21 tablas y más de seis millones de filas: vuelos reales del BTS de Estados Unidos y, alrededor, todo lo que no es público, generado con reglas.
- ★ Quería demostrar tres cosas: trabajar con datos reales a escala, poner la integridad dentro de la base de datos y escribir SQL analítico que se pueda medir.

---

## E2 · Fases · `#fases` · 1:10 (corta 0:40)

**Kicker:** 02 · Cómo se hizo  
**Titular:** De un CREATE TABLE *a una app en vivo*  
**Entradilla:** Siete escalas, de la primera tabla a esta presentación.  
*Palabras visibles (titular + entradilla): 18*

**Timeline (una escala por paso; el avión avanza con el scroll):**

| # | Fecha | Fase | Qué se hizo | Problema | Decisión | Resultado | Fuente |
|---|---|---|---|---|---|---|---|
| 1 | Antes del 16-11 | **Diseño** | Elegí el tema entre aeropuerto, hospitales y hoteles; diseñé el modelo ER y el CREATE TABLE. | — | Aeropuerto, con las 21 tablas agrupadas en bloques. | **21 tablas diseñadas** | registro (antes de la sesión 1) · contexto §1 |
| 2 | Antes del 16-11 | **Primeros datos** | Generadores en Python y nueve catálogos limpios: pais, aeropuerto, aerolinea, clase_cabina, modelo_aeronave, terminal, ruta, pista y puerta_embarque. | 4.738 aerolíneas de OpenFlights no tienen IATA y la columna es CHAR(2) UNIQUE NOT NULL. | Se quedan las que se pueden identificar: 984 con IATA real y 261 con IATA generado desde el nombre. | **9 de 21 tablas con CSV limpio · 1.245 aerolíneas** | registro · notebook c4 |
| 3 | 16-11 | **Carga y verificación** | Los 21 CSV a MySQL con LOAD DATA y un script de verificación. | ruta pierde 1.146 de 37.273 filas por FK (aeropuertos ausentes) y LOAD DATA LOCAL no avisaba: actúa como IGNORE. | Eliminar esas rutas, recalcular distancia_km con Haversine (estaba a 1 km) y que la carga se detenga si pierde filas. | **36.127 rutas válidas · 0 fallos en unas 101 comprobaciones** | registro (sesión 1) |
| 4 | 17-11 | **Datos reales de vuelos** | Cambio de fuente de vuelo, evento_vuelo con PK y FK, carpeta reorganizada y repo público. | nycflights13 solo tenía 2013 y salidas de Nueva York. | BTS On-Time Performance de enero de 2026 y modelo_aeronave de 15 a 33 tipos. | **De 189.665 a 355.006 vuelos** | registro (sesión 2) · contexto §6 |
| 5 | 17-11 | **SQL avanzado** | Triggers y procedimientos, 10 consultas avanzadas, índices medidos con EXPLAIN ANALYZE y README. | Q06 con dos escalas tardaba minutos. | Limitar la CTE recursiva a una escala. | **24/24 tests · Q10 −49 % · pasos 16-32 cerrados** | registro (sesión 2, incidencias) · rendimiento.md |
| 6 | 18 a 20-11 | **App web** | React + Express + mysql2 en 7 fases: consultas, ER, calidad, rendimiento, triggers, explorador, CRUD y asistente. | Enseñar SQL en vivo sin abrir la base de datos a cualquier consulta. | Dos usuarios (app_ro y app_rw), consultas fijas con parámetros y listas blancas. | **118 tests** | estado-app · prompt de la app (reglas de seguridad) |
| 7 | 24-11 | **Diseño y presentación** | Rediseño "cielo, nubes y aviones" y esta presentación dentro de la propia app. | El cristal desenfocado sobre nubes en movimiento bajaba a 24-37 fps en un equipo sin GPU. | Calidad adaptativa: si no llega a 48 fps, quita el desenfoque. | **Contraste AA en todas las páginas** | estado-rediseno-ui |

**Remate:** Siguiente escala: la Torre de Control Predictiva.

<details><summary><b>Ver detalle:</b> Incidencias con más impacto (del registro)</summary>

| Incidencia | Causa | Solución |
|---|---|---|
| ruta pierde 1.146 filas al cargar (error 1452) | Rutas a aeropuertos ausentes de aeropuerto.csv | corregir_ruta.py las elimina: 36.127 filas |
| distancia_km = 1 en todas las rutas | No se calculó al generar el CSV | Haversine (R = 6.371 km) y precios regenerados |
| distancia_km = 1 otra vez (17-11) | Se había perdido la corrección del 16-11 | corregir_distancia_ruta.py con copia en raw_data/ |
| La carga no avisaba de filas perdidas | LOAD DATA LOCAL actúa como IGNORE | El cargador compara filas y se detiene si faltan |
| 97 vuelos perdidos y cancelados con fecha inválida | El cargador no trataba \N como NULL | Ahora acepta celda vacía y \N |
| INSERT INTO billete … SELECT da error 1442 | El trigger de overbooking hace SELECT … FOR UPDATE | Insertar con VALUES o LOAD DATA |
| Q06 con 2 escalas tardaba minutos | La CTE recursiva genera demasiados itinerarios | Q06 limitada a 1 escala |

*Fuente: registro · Incidencias y soluciones*

</details>

**Notas del ponente**
- ★ El proyecto tiene siete escalas. Lo más importante pasó el 16 y el 17 de noviembre.
- El 16 cargué todo y descubrí que LOAD DATA perdía filas sin avisar; desde entonces la carga se detiene si falta una sola.
- El 17 cambié la fuente de vuelos: nycflights13 era de 2013 y solo Nueva York; con el BTS de enero de 2026 y más modelos de avión pasé de 189.665 a 355.006 vuelos.
- ★ Después vinieron triggers, consultas, índices y la app que veis.

---

## E3 · Datos · `#datos` · 0:45 (corta 0:25)

**Kicker:** 03 · Los datos  
**Titular:** Real donde se puede, *sintético donde hace falta*  
**Entradilla:** Cada tabla lleva su etiqueta de origen. Pasa por una para ver de dónde sale y cómo se generó.  
*Palabras visibles (titular + entradilla): 27*

**Mosaico de etiquetas (21 tablas, color por origen; filas en vivo):**

- **Real (7):** pais, aeropuerto, aerolinea, aeronave, pista, ruta, vuelo
- **Manual (3):** clase_cabina, modelo_aeronave, terminal
- **Real + sintético (1):** puerta_embarque
- **Derivado (1):** evento_vuelo
- **Sintético calibrado (9):** empleado, tripulacion_vuelo, pasajero, reserva, billete, tarjeta_embarque, equipaje, mantenimiento, incidencia

| Tabla | Origen | Fuente | Generación | Filas (respaldo) |
|---|---|---|---|---|
| pais | Real | OpenFlights | limpieza.ipynb | 240 |
| aeropuerto | Real | OpenFlights | limpieza.ipynb | 5.906 |
| aerolinea | Real | OpenFlights (261 IATA generados desde el nombre) | limpieza.ipynb + scripts/cargar_aerolinea.py | 1.245 |
| clase_cabina | Manual | A mano (4 clases) | limpieza.ipynb | 4 |
| modelo_aeronave | Manual | A mano, 33 tipos elegidos con analizar_tipos_bts.py | limpieza.ipynb | 33 |
| aeronave | Real | OpenSky aircraft DB 2025-08 | limpieza.ipynb, celda 8 | 24.063 |
| terminal | Manual | Reales solo MAD y BCN; el resto, sintéticas | limpieza.ipynb + scripts/generar_puertas_sinteticas.py | 582 |
| pista | Real | OurAirports | limpieza.ipynb | 7.276 |
| ruta | Real | OpenFlights + pares del BTS; distancias con Haversine | limpieza.ipynb + scripts/corregir_distancia_ruta.py | 37.806 |
| puerta_embarque | Real + sintético | OpenStreetMap (Overpass) + puertas sintéticas sin solapes | limpieza.ipynb + scripts/generar_puertas_sinteticas.py | 3.470 |
| vuelo | Real | BTS On-Time Performance, enero de 2026 (puerta y pista sintéticas) | scripts/generar_vuelo.py | 355.006 |
| evento_vuelo | Derivado | De vuelo: salida y llegada reales; check-in, embarque y cierre por reglas | limpieza.ipynb, celda 10 | 1.789.348 |
| empleado | Sintético calibrado | Faker es_ES | limpieza.ipynb, celda 11 | 92.828 |
| tripulacion_vuelo | Sintético calibrado | Reglas de descanso (60 min antes, 45 después) | limpieza.ipynb, celda 16 | 1.927.914 |
| pasajero | Sintético calibrado | Faker es_ES | limpieza.ipynb, celda 13 | 100.000 |
| reserva | Sintético calibrado | Reglas calibradas | limpieza.ipynb, celda 14 | 383.318 |
| billete | Sintético calibrado | Muestra de 5.000 vuelos; precio según distancia | limpieza.ipynb, celda 14 | 678.760 |
| tarjeta_embarque | Sintético calibrado | Reglas calibradas | limpieza.ipynb, celda 14 | 583.797 |
| equipaje | Sintético calibrado | Reglas calibradas | limpieza.ipynb, celda 14 | 333.205 |
| mantenimiento | Sintético calibrado | Reglas calibradas | limpieza.ipynb, celda 14 | 4.944 |
| incidencia | Sintético calibrado | Reglas calibradas | limpieza.ipynb, celda 14 | 42.008 |

**Fuentes reales:**
- OpenFlights: pais, aeropuerto, aerolinea, ruta
- OurAirports: pista
- OpenStreetMap (Overpass): puerta_embarque
- OpenSky aircraft DB 2025-08: aeronave
- BTS On-Time Performance (transtats.bts.gov): vuelo, enero de 2026

**Sintéticos:** Faker es_ES, semilla 42 y reglas calibradas. Billetes solo para una muestra de 5.000 vuelos.

<details><summary><b>Ver detalle:</b> Fuentes descartadas y por qué</summary>

| Fuente | Por qué no |
|---|---|
| nycflights13 | Solo 2013 y solo salidas de Nueva York |
| nycflights23 | También solo salidas de Nueva York |
| OpenSky / Zenodo flightlist | No trae horario previsto frente a real |
| AENA infovuelos 2018 (muestra de 39.102 vuelos) | No trae la matrícula del avión (solo el modelo) |

*Fuente: registro (sesión 2) · contexto §6*

Criterio para elegir la fuente de vuelo: datos abiertos, a nivel de vuelo, con horario previsto y real y con la matrícula, para poder encadenar los vuelos de cada avión (Q03).

Detalle de aeronave (celda 8): de 616.675 aviones de OpenSky, 33.657 tienen aerolínea conocida por ICAO y 24.063 además un modelo de los 33.

</details>

**Notas del ponente**
- ★ Siete tablas son reales: aeropuertos, aerolíneas y rutas de OpenFlights, pistas de OurAirports, aviones de OpenSky y los vuelos del BTS.
- Lo que no es público, como pasajeros, billetes o tripulaciones, lo generé con Faker y reglas, siempre con semilla 42 para que sea reproducible.
- ★ Descarté otras fuentes porque no tenían horario previsto y real o no traían la matrícula, que necesito para seguir a cada avión.

---

## E4 · Limpieza · `#limpieza` · 0:55 (corta 0:35)

**Kicker:** 04 · La limpieza  
**Titular:** De 544.003 filas *a 355.006 vuelos limpios*  
**Entradilla:** Seis filtros quitan lo que no se puede cruzar con el resto del modelo. Lo que queda encaja con cada CREATE TABLE.  
*Palabras visibles (titular + entradilla): 29*

**Embudo (reproducción):** 544.003 filas
- −1.146 Vuelos desviados (el ENUM de estado no los admite) → **542.857**
- −4.638 Sin matrícula (id_aeronave es NOT NULL) → **538.219**
- −1.953 Aeropuerto que no está en aeropuerto (STT, XWA, STX, EAR) → **536.266**
- −263 Origen sin zona horaria conocida → **536.003**
- −98.972 Matrícula que no está en aeronave → **437.031**
- −82.025 Avión de otra aerolínea que la del vuelo → **355.006**
- Filtros que no descartan nada (etiquetas): Campos obligatorios · Fecha válida · Hora local válida · Con ruta (+1.679 pares añadidos) · Llegada real > salida real · UNIQUE (numero_vuelo, salida_prevista)

**Vuelo de ejemplo para las mini-animaciones:** AA117 JFK → LAX: 14-01-2026 19:40 (Nueva York) → 15-01-2026 00:40 UTC; TAIL_NUM N104NN; 3.974 km (antes, 1 km).

**Cinco tarjetas de limpieza:**

1. **Estructura.** *Problema:* Cada fuente trae sus columnas, sus nulos y sus finales de línea. *Técnica:* Columnas emparejadas por cabecera con el CREATE TABLE; ids 1..N para AUTO_INCREMENT; OpenSky con comillas simples (quotechar="'"); Finales de línea CRLF; NULL como \N en vuelo y celda vacía en el resto. *Resultado:* **21 CSV que cargan sin avisos**. *Antes → después:* «salida_real = \N» → «salida_real = NULL». *(Fuente: contexto §4 · registro (convenciones))*
2. **Tiempo.** *Problema:* El BTS da la hora local de cada aeropuerto y la base de datos guarda UTC. *Técnica:* Hora local → UTC con la zona horaria del aeropuerto de origen; llegada_prevista = salida_prevista + CRS_ELAPSED_TIME; Reales = prevista + DEP_DELAY / ARR_DELAY; Estado: cancelado, retrasado (≥ 15 min) o aterrizado; Desviados excluidos. *Resultado:* **75,8 % aterrizados · 20,1 % retrasados · 4,0 % cancelados**. *Antes → después:* «19:40 en Nueva York» → «00:40 UTC del día siguiente». *(Fuente: contexto §4 · generar_vuelo.py · reproducción)*
3. **Cruce de claves.** *Problema:* Los vuelos hablan en códigos IATA y matrículas; el modelo, en ids. *Técnica:* IATA → id_aeropuerto; (origen, destino) → id_ruta, añadiendo los 1.679 pares que faltaban; TAIL_NUM → matrícula de aeronave; Aerolínea por IATA y la misma que la del avión; Avión → aerolínea por ICAO, porque 261 IATA son generados; typecode → modelo (33 tipos elegidos con analizar_tipos_bts.py). *Resultado:* **De 189.665 a 355.006 vuelos al pasar de 15 a 33 modelos**. *Antes → después:* «TAIL_NUM N104NN» → «aeronave N104NN · Airbus A321-200 · American Airlines». *(Fuente: generar_vuelo.py · notebook c4 y c8 · registro)*
4. **Integridad y corrección.** *Problema:* Rutas hacia aeropuertos que no existen y distancias a 1 km. *Técnica:* 1.146 rutas a aeropuertos inexistentes eliminadas; distancia_km con Haversine (R = 6.371 km) y precios regenerados; Filas basura de aerolinea conservadas: decisión documentada. *Resultado:* **36.127 rutas válidas + 1.679 del BTS = 37.806**. *Antes → después:* «JFK → LAX: 1 km» → «JFK → LAX: 3.974 km». *(Fuente: registro (sesiones 1 y 2) · contexto §6 · reproducción)*
5. **Sintéticos con reglas y verificación.** *Problema:* Los datos inventados tienen que cumplir las mismas reglas que los reales. *Técnica:* Puertas sin solapes: 45 min antes y 10 después; Tripulación con descanso: 60 min antes y 45 después; Órdenes de mantenimiento coherentes; Carga en orden de FK que se detiene si pierde filas (LOAD DATA LOCAL actúa como IGNORE); verificar_aeropuerto.sql: comprobaciones en 11 secciones. *Resultado:* **0 FALLO en la verificación**. *Antes → después:* «dos vuelos en la misma puerta a la vez» → «uno solo, con 45 min antes y 10 después libres». *(Fuente: contexto §4 · registro · generar_puertas_sinteticas.py)*

**Pipeline (en "Ver detalle", como ruta de vuelo):** limpieza.ipynb (catálogos) → celda 8 · aeronave → generar_vuelo.py → generar_puertas_sinteticas.py → corregir_distancia_ruta.py → celdas 10, 11, 16 y 14 → 00_quitar_triggers.sql → importacion.py --reiniciar → verificar_aeropuerto.sql → triggers 01 a 03

<details><summary><b>Ver detalle:</b> El embudo completo y cómo se reproduce</summary>

Cifras obtenidas al volver a ejecutar scripts/generar_vuelo.py el 24-11-2026 sobre raw_data/bts_2025_08.csv y raw_data/ruta_antes_bts.csv, en una copia: da exactamente 355.006 vuelos y el mismo vuelo.csv (ids, rutas, aviones, horas y estado). Solo cambian puerta y pista, que se asignaron después.

| Filtro | Descartadas | Quedan |
|---|---|---|
| Filas brutas del BTS (enero de 2026) | — | 544.003 |
| Desviados | 1.146 | 542.857 |
| Sin matrícula | 4.638 | 538.219 |
| Aeropuerto ausente (STT, XWA, STX, EAR) | 1.953 | 536.266 |
| Sin zona horaria | 263 | 536.003 |
| Matrícula ausente en aeronave | 98.972 | 437.031 |
| Avión de otra aerolínea | 82.025 | 355.006 |

*Fuente: reproducción*

Ojo con una coincidencia: los vuelos desviados (1.146) y las rutas eliminadas el 16-11 (1.146) suman lo mismo, pero son cosas distintas.

</details>

**Notas del ponente**
- ★ Del BTS bajé 544.003 filas y quedaron 355.006, el 65 %.
- Casi todo lo que se pierde es por cruzar con los aviones: 99.000 vuelos tienen una matrícula que no está en OpenSky y 82.000 los opera un avión de otra aerolínea.
- La limpieza fue de cinco tipos: estructura, tiempo, cruce de claves, integridad y sintéticos con reglas. Por ejemplo, este AA117 salió a las 19:40 en Nueva York y en la base de datos está a las 00:40 UTC.
- ★ Todo se puede reproducir: lo volví a ejecutar y da exactamente los mismos vuelos.

---

## E5 · Modelo · `#modelo` · 0:50 (corta 0:35)

**Kicker:** 05 · El modelo  
**Titular:** 21 tablas en *siete bloques*  
**Entradilla:** Dibujado con las claves foráneas reales de INFORMATION_SCHEMA. Pasa por un bloque para ver sus relaciones.  
*Palabras visibles (titular + entradilla): 21*

**Cifras (en vivo, `/api/modelo`):** 27 claves foráneas · 10 CHECK

**Bloques (cada uno enlaza a `/modelo?bloque=…`):** Catálogos (6) · Infraestructura (3) · Operaciones (3) · Personal (2) · Ventas (5) · Mantenimiento (1) · Incidencias (1)

**Decisiones de diseño:**
- **vuelo, en el centro:** Une ruta, aeronave y la puerta y la pista del aeropuerto de origen.
- **ruta:** UNIQUE (origen, destino) y CHECK origen <> destino.
- **billete:** UNIQUE (vuelo, asiento) y UNIQUE (vuelo, pasajero).
- **evento_vuelo sin partición:** En MySQL una tabla particionada no admite claves foráneas: se prefirió la FK a vuelo.
- **lat/lon en FLOAT:** Decisión intencionada, distinta del ER original.
- **Reglas temporales en triggers:** MySQL no tiene EXCLUDE para prohibir solapes.

**CTA:** Explorar el modelo ER → `/modelo`

<details><summary><b>Ver detalle:</b> Bloques y tablas</summary>

| Bloque | Tablas |
|---|---|
| Catálogos | pais, aeropuerto, aerolinea, modelo_aeronave, aeronave, clase_cabina |
| Infraestructura | terminal, puerta_embarque, pista |
| Operaciones | ruta, vuelo, evento_vuelo |
| Personal | empleado, tripulacion_vuelo |
| Ventas | pasajero, reserva, billete, tarjeta_embarque, equipaje |
| Mantenimiento | mantenimiento |
| Incidencias | incidencia |

*Fuente: backend services/tablas.ts*

Las claves foráneas se leen de INFORMATION_SCHEMA.KEY_COLUMN_USAGE (el mismo endpoint que la página del modelo ER).

</details>

**Notas del ponente**
- ★ El modelo tiene 21 tablas en siete bloques, con 27 claves foráneas y 10 CHECK.
- vuelo es el centro: une ruta, avión, puerta y pista.
- ★ Dos decisiones que me preguntan a menudo: evento_vuelo no está particionada porque en MySQL una tabla particionada no admite claves foráneas, y las reglas de solapes van en triggers porque MySQL no tiene EXCLUDE.

---

## E6 · Integridad · `#integridad` · 0:45 (corta 0:30)

**Kicker:** 06 · Integridad  
**Titular:** Las reglas viven *en la base de datos*  
**Entradilla:** Seis triggers llaman a cinco procedimientos. Si un dato rompe una regla, MySQL lo rechaza, venga de donde venga.  
*Palabras visibles (titular + entradilla): 27*

**Reglas (con mini-diagrama del solape prohibido):**
- **Puerta y pista:** Una puerta está ocupada de 45 min antes de la salida a 10 min después; dos salidas de la misma pista, al menos a 2 min. *(sp_validar_puerta · sp_validar_pista)*
- **Aeronave:** Sin dos vuelos a la vez (tocarse vale) y sin orden de mantenimiento abierta. *(sp_validar_aeronave)*
- **Billete:** Sin overbooking: bloquea el vuelo con SELECT … FOR UPDATE y cuenta los no cancelados. No se vende en un vuelo cancelado. *(sp_validar_billete)*
- **Tripulación:** Ocupa de 60 min antes de la salida a 45 min después de la llegada, sin solapes. *(sp_validar_descanso)*

**Anillo:** 24/24 tests (README) + comprobaciones **en vivo** de `/api/calidad`.

**CTA:** Probar los triggers en vivo → `/triggers` · Ver la verificación → `/calidad`

<details><summary><b>Ver detalle:</b> Cómo se prueba</summary>

- sql/99_tests_triggers.sql: CALL sp_test_triggers() prueba 24 casos con datos marcados (códigos con #, matrículas TEST-*) y lo deshace todo con ROLLBACK.
- La página de triggers ejecuta cada regla contra tu base de datos dentro de una transacción con ROLLBACK y enseña el error real (SIGNAL 45000, errno 1644) y el COUNT(*) antes y después.
- Los vuelos cancelados no ocupan nada. En UPDATE solo se valida lo que cambia.
- Limitación: INSERT INTO billete … SELECT … FROM vuelo da error 1442 por el FOR UPDATE; se inserta con VALUES o LOAD DATA.
- Los triggers validan datos nuevos: los ~820 solapes de horas reales del BTS siguen en los datos históricos.

</details>

**Notas del ponente**
- ★ Las reglas del negocio no están en la app: están en MySQL, en triggers que llaman a procedimientos.
- Puertas, pistas, aviones, overbooking y descanso de tripulación. El overbooking bloquea la fila del vuelo con FOR UPDATE para que dos ventas a la vez no se cuelen.
- ★ Tengo 24 casos de prueba que pasan todos, y la verificación de calidad da cero fallos.

---

## E7 · Consultas · `#consultas` · 1:05 (corta 0:45)

**Kicker:** 07 · SQL avanzado  
**Titular:** Diez consultas *que cuentan algo*  
**Entradilla:** Cada escala responde una pregunta de negocio con una técnica distinta. Todas se ejecutan en vivo.  
*Palabras visibles (titular + entradilla): 21*

**Ruta de 10 escalas (cada una enlaza a su consulta):**

| Escala | Consulta | Técnica | Enlace |
|---|---|---|---|
| Q01 | Puntualidad por aerolínea | RANK · AVG OVER | `/consultas/q01` |
| Q02 | Cuartiles de retraso por aeropuerto | NTILE | `/consultas/q02` |
| Q03 | Retrasos en cascada | LAG | `/consultas/q03` |
| Q04 | Media móvil de 7 días | CTE recursiva · ventana de filas | `/consultas/q04` |
| Q05 | Rachas de días malos | Gaps & islands | `/consultas/q05` |
| Q06 | Conexiones con una escala | CTE recursiva | `/consultas/q06` |
| Q07 | Utilización frente a mantenimiento | CTE agregadas · LEFT JOIN | `/consultas/q07` |
| Q08 | Ingresos por aerolínea y clase | WITH ROLLUP | `/consultas/q08` |
| Q09 | Mejor y peor ocupación | Subconsulta correlacionada | `/consultas/q09` |
| Q10 | Pasajeros frecuentes sin cancelaciones | NOT EXISTS | `/consultas/q10` |

**Destacado Q03:** «**≈ 50 %** (en vivo) de los vuelos que salen con 15 min o más de retraso venían de una llegada tardía del mismo avión.»

**CTA:** Ver las 10 consultas → `/consultas`

<details><summary><b>Ver detalle:</b> Qué responde cada consulta</summary>

- Q01 · ¿Qué aerolíneas son más puntuales y cuánto se separan de la media? (CTE, RANK, AVG OVER)
- Q02 · ¿Qué aeropuertos grandes están en el peor cuartil de retraso? (NTILE)
- Q03 · ¿Cuántos retrasos vienen de que el mismo avión llegó tarde antes? (LAG por aeronave)
- Q04 · ¿Cómo evoluciona la puntualidad día a día? (calendario con CTE recursiva y media móvil de 7 días)
- Q05 · ¿Qué aeropuertos encadenan días malos seguidos? (gaps and islands con ROW_NUMBER)
- Q06 · ¿Adónde se llega desde un aeropuerto en un día, con una escala? (CTE recursiva limitada a 1 escala)
- Q07 · ¿Qué aviones vuelan mucho y cuáles pasan tiempo en mantenimiento? (CTE agregadas por separado)
- Q08 · ¿Cuánto ingresa cada aerolínea por clase, con subtotales? (WITH ROLLUP)
- Q09 · ¿Qué vuelos tienen mejor y peor ocupación frente a su ruta? (subconsulta correlacionada, AVG OVER)
- Q10 · ¿Quién vuela mucho y nunca cancela? (NOT EXISTS, HAVING)

Títulos completos, preguntas y técnicas: /api/consultas (registro de la app, que lee sql/04_consultas_avanzadas.sql).

</details>

**Notas del ponente**
- ★ Diez consultas, cada una con una técnica distinta: rankings, cuartiles, LAG, medias móviles con un calendario recursivo, gaps and islands, una CTE recursiva de conexiones, ROLLUP y NOT EXISTS.
- La que más me gusta es la Q03: la mitad de los vuelos que salen con retraso venían de un avión que llegó tarde antes. Es el efecto cascada.
- ★ Cada una tiene su página con la gráfica, la tabla, el tiempo y el SQL exacto.

---

## E8 · Rendimiento · `#rendimiento` · 0:30 (corta 0:20)

**Kicker:** 08 · Rendimiento  
**Titular:** Índices *medidos*, no supuestos  
**Entradilla:** Cada índice se justificó con EXPLAIN ANALYZE antes y después.  
*Palabras visibles (titular + entradilla): 15*

**Barras:** Q10 · sin índice nuevo: 1.932 ms · Q10 · con idx_billete_pasajero_estado: 988 ms · **−49 %**

**Nota:** MySQL 8.0.44. El «antes» pudo ser una primera ejecución en frío.

**Índices:**
- `billete (id_vuelo, estado)` — Q09: el COUNT se resuelve solo en el índice (2,33 → 1,14 s en MariaDB)
- `billete (id_pasajero, estado, id_vuelo, precio)` — Q10: índice que cubre la consulta y el NOT EXISTS

**Descartados:**
- `vuelo (id_ruta, salida_prevista, estado)` — Q06: 7,8 → 7,9 s, sin mejora
- `vuelo (estado, id_aeronave)` — Q01 y Q07: dentro del ruido y con coste de escritura

<details><summary><b>Ver detalle:</b> Metodología</summary>

- Mejor de 3 ejecuciones con caché caliente y revisión del plan (filas leídas y método de acceso).
- Planes detallados en MariaDB 10.11; tiempos de Q10 antes y después y de Q09 después repetidos en MySQL 8.0.44 (buffer pool de 128 MB).
- Q10 en MariaDB: 0,78 → 0,45 s (−42 %). En MySQL 8: 1.932 → 988 ms (−49 %).
- Coste: billete es la tabla con más escrituras; los índices se crean después de LOAD DATA.
- Con la CTE de Q06 sin límite (2 escalas) la consulta tardaba ~1,5 min y con un índice extra empeoró a ~5 min: un índice no es gratis.

</details>

**Notas del ponente**
- ★ No añadí índices por intuición: medí antes y después con EXPLAIN ANALYZE.
- Q10 bajó de casi dos segundos a menos de uno en MySQL 8, un 49 % menos; con la salvedad de que la primera medida pudo ser en frío.
- ★ Y también enseño los que descarté, porque no mejoraban y cuestan en cada escritura.

---

## E9 · Calidad · `#calidad` · 0:35 (corta 0:20)

**Kicker:** 09 · Calidad y límites  
**Titular:** Lo que *no* es perfecto, y por qué  
**Entradilla:** La verificación se ejecuta sobre los datos cargados. Los límites están medidos y documentados.  
*Palabras visibles (titular + entradilla): 22*

**Verificación (en vivo, `/api/calidad`; respaldo de tu MySQL):** total 113 · OK 91 · INFO 21 · REVISAR 1 · FALLO 0

**Límites:**
- Solo sobrevive el 65 % de las filas del BTS
- Hay vuelos de 8 aerolíneas de EE. UU.
- Solo el 16,8 % de los aviones tiene algún vuelo
- Puerta y pista de cada vuelo son sintéticas
- Billetes solo para 5.000 vuelos
- ~820 pares de vuelos del mismo avión se solapan con horas reales
- Todas las horas están en UTC

<details><summary><b>Ver detalle:</b> El único REVISAR</summary>

«Misma aeronave en dos vuelos solapados (horas reales)»: unos 820 pares. Es ruido de los datos reales del BTS (cambios de avión, retrasos). Se acepta y se documenta; los triggers impiden que entren solapes nuevos.

La lista de limitaciones completa sale del README (en vivo: /api/calidad limitaciones).

</details>

**Notas del ponente**
- ★ No todo es perfecto y prefiero decirlo yo.
- Me quedo con el 65 % de los vuelos, de 8 aerolíneas; la puerta y la pista son sintéticas y los billetes solo existen para 5.000 vuelos.
- ★ La verificación da cero fallos y un único aviso: unos 820 solapes que vienen así en los datos reales.

---

## E10 · La app · `#app` · 0:25 (corta 0:10)

**Kicker:** 10 · La app  
**Titular:** Todo esto, *en vivo*  
**Entradilla:** Cada pantalla enseña el SQL que ejecuta y cuánto tarda.  
*Palabras visibles (titular + entradilla): 14*

**Accesos:**
- `/consultas` **Consultas** — Q01–Q10 con gráfica, tabla, tiempo y SQL
- `/modelo` **Modelo ER** — Diagrama en vivo desde INFORMATION_SCHEMA
- `/triggers` **Triggers** — Cada regla rechaza su caso, con ROLLBACK
- `/rendimiento` **Rendimiento** — EXPLAIN ANALYZE en vivo de Q09 y Q10
- `/calidad` **Calidad** — Resultados de verificar_aeropuerto.sql
- `/explorador` **Explorador** — Las 21 tablas con filtros, orden y paginación por clave
- `/crud` **CRUD** — Simular con ROLLBACK o confirmar con COMMIT
- `/asistente` **Asistente** — Crear un vuelo paso a paso con NOT EXISTS
- `/readme` **README** — El texto completo del repositorio

**La app:** React + Vite + TypeScript · Express + mysql2 + zod · 118 tests de la API · app_ro solo lee; app_rw solo escribe en las tablas del CRUD y del asistente · Nunca SQL libre: consultas fijas, parámetros y listas blancas

**Siguiente paso: Torre de Control Predictiva:** Variables de retraso en cascada calculadas en SQL · Modelo de ML encadenado por matrícula (Q03 ya mide el efecto) · Grafo de conexiones a partir de Q06 · Panel de disrupciones (IROPs)

**Notas del ponente**
- ★ Todo lo que os he contado se puede tocar en la app: cada pantalla enseña su SQL y su tiempo.
- La app usa dos usuarios de MySQL con permisos mínimos y nunca ejecuta SQL libre.
- ★ El siguiente paso es una torre de control que prediga retrasos en cascada a partir de lo que ya mide la Q03.

---

## E11 · Cierre · `#cierre` · 0:10

**En pantalla:** Fin del trayecto · Gracias. *¿Preguntas?* · GitHub (github.com/carmonaa0116/aeropuerto-sql) · LinkedIn (Alejandro Carmona Rodero) · README (El proyecto por escrito). El avión aterriza y el cielo pasa a atardecer.

**Notas del ponente**
- ★ Y aterrizamos. Muchas gracias; si tenéis alguna pregunta, encantado.
