-- =====================================================================
-- 90_reducir_para_demo.sql
-- Genera la versión reducida de la base de datos para publicarla online
-- (límite de 0,5 GB del plan gratuito de Railway).
--
-- Trabaja SIEMPRE sobre la copia aeropuerto_demo, nunca sobre aeropuerto.
-- Conserva los primeros días de vuelos (~33 % de los vuelos) y todo lo que
-- depende de ellos. Las tablas de referencia, pasajeros, empleados y
-- mantenimiento se quedan enteras.
--
-- Cómo usarlo (PowerShell, desde cualquier carpeta):
--   $bin = "C:\Program Files\MySQL\MySQL Server 8.0\bin"
--   & "$bin\mysqldump.exe" -u root -p --single-transaction --skip-triggers aeropuerto --result-file="$HOME\Desktop\aeropuerto_completa.sql"
--   & "$bin\mysql.exe" -u root -p -e "CREATE DATABASE aeropuerto_demo CHARACTER SET utf8mb4"
--   & "$bin\mysql.exe" -u root -p aeropuerto_demo -e "source C:/Users/aleja/Desktop/aeropuerto_completa.sql"
--   & "$bin\mysql.exe" -u root -p -e "source C:/Users/aleja/Desktop/Ironhack/sql-aeropuerto/sql/90_reducir_para_demo.sql"
--
-- Los triggers y procedimientos no van en la copia: se instalan después en
-- el servidor de destino con sql/01-03 y app/backend/sql/.
-- =====================================================================

USE aeropuerto_demo;

-- Porcentaje de vuelos que se conserva (0.33 = un tercio)
SET @porcentaje = 0.33;

-- ---------------------------------------------------------------------
-- 1. Fecha de corte: primer día en que el acumulado de vuelos llega al %
-- ---------------------------------------------------------------------
SELECT MIN(dia) INTO @fecha_corte
FROM (
    SELECT dia,
           SUM(n) OVER (ORDER BY dia) / SUM(n) OVER () AS acumulado
    FROM (
        SELECT DATE(salida_prevista) AS dia, COUNT(*) AS n
        FROM vuelo
        GROUP BY DATE(salida_prevista)
    ) por_dia
) acumulados
WHERE acumulado >= @porcentaje;

SET @limite = @fecha_corte + INTERVAL 1 DAY;

SELECT (SELECT MIN(salida_prevista) FROM vuelo) AS primer_vuelo,
       @fecha_corte                            AS ultimo_dia_conservado;

-- ---------------------------------------------------------------------
-- 2. Qué se borra
-- ---------------------------------------------------------------------
DROP TEMPORARY TABLE IF EXISTS tmp_vuelo_borrar;
CREATE TEMPORARY TABLE tmp_vuelo_borrar (id_vuelo INT PRIMARY KEY)
SELECT id_vuelo
FROM vuelo
WHERE salida_prevista >= @limite;

-- Reservas que solo tienen billetes en vuelos que se borran
-- (las que también tienen billetes en vuelos conservados se quedan)
DROP TEMPORARY TABLE IF EXISTS tmp_reserva_borrar;
CREATE TEMPORARY TABLE tmp_reserva_borrar (id_reserva INT PRIMARY KEY)
SELECT DISTINCT b.id_reserva
FROM billete b
JOIN tmp_vuelo_borrar t ON t.id_vuelo = b.id_vuelo
WHERE NOT EXISTS (
    SELECT 1
    FROM billete b2
    JOIN vuelo v ON v.id_vuelo = b2.id_vuelo
    WHERE b2.id_reserva = b.id_reserva
      AND v.salida_prevista < @limite
);

-- ---------------------------------------------------------------------
-- 3. Borrado de hijos a padres (las FK no tienen ON DELETE CASCADE)
-- ---------------------------------------------------------------------
DELETE te
FROM tarjeta_embarque te
JOIN billete b          ON b.id_billete = te.id_billete
JOIN tmp_vuelo_borrar t ON t.id_vuelo = b.id_vuelo;

DELETE e
FROM equipaje e
JOIN billete b          ON b.id_billete = e.id_billete
JOIN tmp_vuelo_borrar t ON t.id_vuelo = b.id_vuelo;

DELETE b
FROM billete b
JOIN tmp_vuelo_borrar t ON t.id_vuelo = b.id_vuelo;

DELETE r
FROM reserva r
JOIN tmp_reserva_borrar x ON x.id_reserva = r.id_reserva;

DELETE ev
FROM evento_vuelo ev
JOIN tmp_vuelo_borrar t ON t.id_vuelo = ev.id_vuelo;

DELETE tv
FROM tripulacion_vuelo tv
JOIN tmp_vuelo_borrar t ON t.id_vuelo = tv.id_vuelo;

DELETE i
FROM incidencia i
JOIN tmp_vuelo_borrar t ON t.id_vuelo = i.id_vuelo;

DELETE v
FROM vuelo v
JOIN tmp_vuelo_borrar t ON t.id_vuelo = v.id_vuelo;

DROP TEMPORARY TABLE tmp_vuelo_borrar;
DROP TEMPORARY TABLE tmp_reserva_borrar;

-- ---------------------------------------------------------------------
-- 4. Recuperar el espacio y medir el tamaño real
--    (sin OPTIMIZE, information_schema sigue mostrando el tamaño antiguo)
-- ---------------------------------------------------------------------
OPTIMIZE TABLE evento_vuelo, billete, tripulacion_vuelo, vuelo,
               reserva, tarjeta_embarque, equipaje, incidencia;

SELECT table_name,
       table_rows,
       ROUND((data_length + index_length) / 1024 / 1024) AS mb
FROM information_schema.tables
WHERE table_schema = 'aeropuerto_demo'
ORDER BY mb DESC;

SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024) AS mb_total
FROM information_schema.tables
WHERE table_schema = 'aeropuerto_demo';
