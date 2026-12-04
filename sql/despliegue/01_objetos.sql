-- =====================================================================
-- sql/despliegue/01_objetos.sql
-- Triggers, procedimientos sp_validar_* y sp_demo_trigger para la base de
-- datos online (Railway). Es la unión de:
--   sql/01_triggers_vuelo.sql, sql/02_triggers_ventas.sql,
--   sql/03_triggers_tripulacion.sql y app/backend/sql/01_demo_triggers.sql
-- sin los GRANT a 'app_rw'@'127.0.0.1' (en Railway los usuarios van con
-- host '%': ver 02_usuarios.sql, que se ejecuta después).
-- Si cambias alguno de esos archivos, cambia también este.
-- =====================================================================

-- ---------------------------------------------------------------------
-- sql/01_triggers_vuelo.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- 01_triggers_vuelo.sql  --  Bloque 4 (SQL avanzado), filas 25-27 del plan
--
-- MySQL no tiene EXCLUDE (PostgreSQL), asi que los solapes se controlan con
-- triggers BEFORE INSERT / BEFORE UPDATE sobre vuelo. Para no duplicar codigo
-- (un trigger de INSERT y otro de UPDATE), la logica vive en procedimientos
-- sp_validar_* que ambos llaman.
--
-- Reglas (coinciden con generar_puertas_sinteticas.py y verificar_aeropuerto.sql):
--   PUERTA   ocupada de [salida_prevista - 45 min] a [max(salida prevista, real) + 10 min]
--            y debe ser del aeropuerto de ORIGEN de la ruta.
--   PISTA    dos salidas por la misma pista deben separarse >= 2 min (separacion
--            minima simplificada). Debe ser del aeropuerto de origen.
--   AERONAVE no puede estar en dos vuelos a la vez (horas PREVISTAS, tocarse no
--            es solapar) ni volar durante una orden de mantenimiento.
--   Un vuelo 'cancelado' no ocupa nada y no se valida.
--
-- Limitaciones (para el README): vuelo.id_pista es solo la pista de salida
-- (no se modelan aterrizajes); las horas REALES del BTS pueden solapar aeronaves
-- (~820 casos ya cargados): el trigger controla datos NUEVOS, no revisa los viejos.
--
-- ORDEN: ejecutar DESPUES de cargar los datos (importacion.py). Antes de recargar
-- con --reiniciar, ejecutar 00_quitar_triggers.sql (LOAD DATA dispara triggers).
-- =====================================================================
USE aeropuerto;

DROP TRIGGER IF EXISTS trg_vuelo_bi;
DROP TRIGGER IF EXISTS trg_vuelo_bu;
DROP PROCEDURE IF EXISTS sp_validar_puerta;
DROP PROCEDURE IF EXISTS sp_validar_pista;
DROP PROCEDURE IF EXISTS sp_validar_aeronave;

DELIMITER $$

CREATE PROCEDURE sp_validar_puerta(
    IN p_id_vuelo INT, IN p_id_ruta INT, IN p_id_puerta INT,
    IN p_salida_prevista DATETIME, IN p_salida_real DATETIME)
BEGIN
    DECLARE v_ini DATETIME;
    DECLARE v_fin DATETIME;
    DECLARE v_aero_puerta INT DEFAULT NULL;
    DECLARE v_aero_origen INT DEFAULT NULL;
    DECLARE v_otro VARCHAR(10) DEFAULT NULL;
    DECLARE v_msg VARCHAR(120);

    IF p_id_puerta IS NOT NULL THEN
        SELECT t.id_aeropuerto INTO v_aero_puerta
          FROM puerta_embarque p JOIN terminal t ON t.id_terminal = p.id_terminal
         WHERE p.id_puerta = p_id_puerta;
        SELECT id_aeropuerto_origen INTO v_aero_origen FROM ruta WHERE id_ruta = p_id_ruta;

        IF v_aero_puerta <> v_aero_origen THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La puerta no es del aeropuerto de origen del vuelo';
        END IF;

        SET v_ini = p_salida_prevista - INTERVAL 45 MINUTE;
        SET v_fin = GREATEST(p_salida_prevista, COALESCE(p_salida_real, p_salida_prevista)) + INTERVAL 10 MINUTE;

        -- El BETWEEN de +-2 dias permite usar idx_vuelo_puerta_salida (id_puerta, salida_prevista)
        SELECT v.numero_vuelo INTO v_otro
          FROM vuelo v
         WHERE v.id_puerta = p_id_puerta
           AND v.id_vuelo <> COALESCE(p_id_vuelo, 0)
           AND v.estado <> 'cancelado'
           AND v.salida_prevista BETWEEN p_salida_prevista - INTERVAL 2 DAY AND p_salida_prevista + INTERVAL 2 DAY
           AND v.salida_prevista - INTERVAL 45 MINUTE < v_fin
           AND GREATEST(v.salida_prevista, COALESCE(v.salida_real, v.salida_prevista)) + INTERVAL 10 MINUTE > v_ini
         LIMIT 1;

        IF v_otro IS NOT NULL THEN
            SET v_msg = CONCAT('Solape de puerta con el vuelo ', v_otro);
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
        END IF;
    END IF;
END$$

CREATE PROCEDURE sp_validar_pista(
    IN p_id_vuelo INT, IN p_id_ruta INT, IN p_id_pista INT, IN p_salida_prevista DATETIME)
BEGIN
    DECLARE v_aero_pista INT DEFAULT NULL;
    DECLARE v_aero_origen INT DEFAULT NULL;
    DECLARE v_otro VARCHAR(10) DEFAULT NULL;
    DECLARE v_msg VARCHAR(120);

    IF p_id_pista IS NOT NULL THEN
        SELECT id_aeropuerto INTO v_aero_pista FROM pista WHERE id_pista = p_id_pista;
        SELECT id_aeropuerto_origen INTO v_aero_origen FROM ruta WHERE id_ruta = p_id_ruta;

        IF v_aero_pista <> v_aero_origen THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La pista no es del aeropuerto de origen del vuelo';
        END IF;

        -- Separacion minima de 2 minutos entre salidas por la misma pista
        SELECT v.numero_vuelo INTO v_otro
          FROM vuelo v
         WHERE v.id_pista = p_id_pista
           AND v.id_vuelo <> COALESCE(p_id_vuelo, 0)
           AND v.estado <> 'cancelado'
           AND v.salida_prevista > p_salida_prevista - INTERVAL 2 MINUTE
           AND v.salida_prevista < p_salida_prevista + INTERVAL 2 MINUTE
         LIMIT 1;

        IF v_otro IS NOT NULL THEN
            SET v_msg = CONCAT('Pista ocupada: salida a menos de 2 min del vuelo ', v_otro);
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
        END IF;
    END IF;
END$$

CREATE PROCEDURE sp_validar_aeronave(
    IN p_id_vuelo INT, IN p_id_aeronave INT,
    IN p_salida_prevista DATETIME, IN p_llegada_prevista DATETIME)
BEGIN
    DECLARE v_otro VARCHAR(10) DEFAULT NULL;
    DECLARE v_mant VARCHAR(50) DEFAULT NULL;
    DECLARE v_msg VARCHAR(120);

    -- Dos vuelos se solapan si cada uno sale antes de que llegue el otro.
    -- Cota inferior de 2 dias (ningun vuelo dura tanto) para usar idx_vuelo_aeronave_salida.
    SELECT v.numero_vuelo INTO v_otro
      FROM vuelo v
     WHERE v.id_aeronave = p_id_aeronave
       AND v.id_vuelo <> COALESCE(p_id_vuelo, 0)
       AND v.estado <> 'cancelado'
       AND v.salida_prevista > p_salida_prevista - INTERVAL 2 DAY
       AND v.salida_prevista < p_llegada_prevista
       AND v.llegada_prevista > p_salida_prevista
     LIMIT 1;

    IF v_otro IS NOT NULL THEN
        SET v_msg = CONCAT('La aeronave ya esta en el vuelo ', v_otro, ' a esa hora');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    -- Orden de mantenimiento abierta (fecha_fin NULL) = sin fin conocido
    SELECT m.tipo INTO v_mant
      FROM mantenimiento m
     WHERE m.id_aeronave = p_id_aeronave
       AND m.fecha_inicio < p_llegada_prevista
       AND COALESCE(m.fecha_fin, '9999-12-31 23:59:59') > p_salida_prevista
     LIMIT 1;

    IF v_mant IS NOT NULL THEN
        SET v_msg = CONCAT('La aeronave esta en mantenimiento (', v_mant, ') en ese horario');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;
END$$

CREATE TRIGGER trg_vuelo_bi BEFORE INSERT ON vuelo FOR EACH ROW
BEGIN
    IF NEW.estado <> 'cancelado' THEN
        CALL sp_validar_puerta(NEW.id_vuelo, NEW.id_ruta, NEW.id_puerta, NEW.salida_prevista, NEW.salida_real);
        CALL sp_validar_pista(NEW.id_vuelo, NEW.id_ruta, NEW.id_pista, NEW.salida_prevista);
        CALL sp_validar_aeronave(NEW.id_vuelo, NEW.id_aeronave, NEW.salida_prevista, NEW.llegada_prevista);
    END IF;
END$$

-- En UPDATE solo se valida lo que cambia: asi un UPDATE inocuo (p. ej. solo el estado)
-- sobre una fila antigua que ya solapaba no falla por culpa de datos heredados.
CREATE TRIGGER trg_vuelo_bu BEFORE UPDATE ON vuelo FOR EACH ROW
BEGIN
    IF NEW.estado <> 'cancelado' THEN
        IF NOT (NEW.id_puerta <=> OLD.id_puerta AND NEW.id_ruta = OLD.id_ruta
                AND NEW.salida_prevista = OLD.salida_prevista
                AND NEW.salida_real <=> OLD.salida_real AND NEW.estado = OLD.estado) THEN
            CALL sp_validar_puerta(NEW.id_vuelo, NEW.id_ruta, NEW.id_puerta, NEW.salida_prevista, NEW.salida_real);
        END IF;
        IF NOT (NEW.id_pista <=> OLD.id_pista AND NEW.id_ruta = OLD.id_ruta
                AND NEW.salida_prevista = OLD.salida_prevista AND NEW.estado = OLD.estado) THEN
            CALL sp_validar_pista(NEW.id_vuelo, NEW.id_ruta, NEW.id_pista, NEW.salida_prevista);
        END IF;
        IF NOT (NEW.id_aeronave = OLD.id_aeronave AND NEW.salida_prevista = OLD.salida_prevista
                AND NEW.llegada_prevista = OLD.llegada_prevista AND NEW.estado = OLD.estado) THEN
            CALL sp_validar_aeronave(NEW.id_vuelo, NEW.id_aeronave, NEW.salida_prevista, NEW.llegada_prevista);
        END IF;
    END IF;
END$$

DELIMITER ;

-- ---------------------------------------------------------------------
-- sql/02_triggers_ventas.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- 02_triggers_ventas.sql  --  Bloque 4 (SQL avanzado), fila 28 del plan
-- Overbooking y asiento duplicado en billete.
--
--   ASIENTO DUPLICADO: ya lo cubre UNIQUE (id_vuelo, asiento) del esquema (error 1062).
--       Un billete cancelado conservaba su asiento y bloqueaba la reventa, asi que al
--       cancelar el trigger pone asiento = NULL (UNIQUE admite varios NULL).
--   OVERBOOKING: billetes no cancelados >= capacidad_total del modelo -> error.
--       Se bloquea la fila del vuelo (FOR UPDATE) para que dos ventas simultaneas del
--       ultimo asiento se serialicen y no pasen las dos.
--   Tampoco se venden billetes de un vuelo cancelado.
--
-- Nota: por el FOR UPDATE, un INSERT INTO billete ... SELECT ... FROM vuelo puede dar
-- el error 1442 (el trigger bloquea la misma tabla que lee la sentencia). Inserta con
-- VALUES / LOAD DATA, o resuelve antes los ids (probado: asi funciona).
--
-- ORDEN: despues de cargar los datos. Antes de recargar: 00_quitar_triggers.sql
-- =====================================================================
USE aeropuerto;

DROP TRIGGER IF EXISTS trg_billete_bi;
DROP TRIGGER IF EXISTS trg_billete_bu;
DROP PROCEDURE IF EXISTS sp_validar_billete;

DELIMITER $$

CREATE PROCEDURE sp_validar_billete(IN p_id_billete INT, IN p_id_vuelo INT)
BEGIN
    DECLARE v_estado_vuelo VARCHAR(20) DEFAULT NULL;
    DECLARE v_id_aeronave INT DEFAULT NULL;
    DECLARE v_capacidad INT DEFAULT NULL;
    DECLARE v_vendidos INT DEFAULT 0;

    -- Solo se bloquea la fila de vuelo (no la de modelo_aeronave, compartida por miles de vuelos)
    SELECT estado, id_aeronave INTO v_estado_vuelo, v_id_aeronave
      FROM vuelo WHERE id_vuelo = p_id_vuelo FOR UPDATE;

    IF v_estado_vuelo = 'cancelado' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No se pueden vender billetes de un vuelo cancelado';
    END IF;

    SELECT m.capacidad_total INTO v_capacidad
      FROM aeronave a JOIN modelo_aeronave m ON m.id_modelo = a.id_modelo
     WHERE a.id_aeronave = v_id_aeronave;

    SELECT COUNT(*) INTO v_vendidos
      FROM billete
     WHERE id_vuelo = p_id_vuelo AND estado <> 'cancelado' AND id_billete <> COALESCE(p_id_billete, 0);

    IF v_vendidos >= v_capacidad THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Overbooking: el vuelo no tiene plazas libres';
    END IF;
END$$

CREATE TRIGGER trg_billete_bi BEFORE INSERT ON billete FOR EACH ROW
BEGIN
    IF NEW.estado <> 'cancelado' THEN
        CALL sp_validar_billete(NEW.id_billete, NEW.id_vuelo);
    END IF;
END$$

CREATE TRIGGER trg_billete_bu BEFORE UPDATE ON billete FOR EACH ROW
BEGIN
    IF NEW.estado = 'cancelado' AND OLD.estado <> 'cancelado' THEN
        SET NEW.asiento = NULL;                       -- libera el asiento
    ELSEIF NEW.estado <> 'cancelado' AND (OLD.estado = 'cancelado' OR NEW.id_vuelo <> OLD.id_vuelo) THEN
        CALL sp_validar_billete(NEW.id_billete, NEW.id_vuelo);   -- reactivar o cambiar de vuelo ocupa plaza
    END IF;
END$$

DELIMITER ;

-- ---------------------------------------------------------------------
-- sql/03_triggers_tripulacion.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- 03_triggers_tripulacion.sql  --  Bloque 4 (SQL avanzado), fila 29 del plan
-- Descanso minimo de la tripulacion.
--
-- Un empleado "ocupa" un vuelo desde 60 min antes de la salida prevista (presentacion)
-- hasta 45 min despues de la llegada (real si existe, si no prevista). Dos asignaciones
-- del mismo empleado no pueden solaparse (equivale a los 105 min de
-- verificar_aeropuerto.sql, y a los parametros de la celda 16 del notebook).
-- Los vuelos cancelados no cuentan. Tocarse justo en el limite esta permitido.
--
-- ORDEN: despues de cargar los datos (con 1,9 M de filas en tripulacion_vuelo el
-- trigger ralentizaria mucho la carga). Antes de recargar: 00_quitar_triggers.sql
-- =====================================================================
USE aeropuerto;

DROP TRIGGER IF EXISTS trg_tripulacion_bi;
DROP TRIGGER IF EXISTS trg_tripulacion_bu;
DROP PROCEDURE IF EXISTS sp_validar_descanso;

DELIMITER $$

CREATE PROCEDURE sp_validar_descanso(IN p_id_vuelo INT, IN p_id_empleado INT)
BEGIN
    DECLARE v_ini DATETIME DEFAULT NULL;
    DECLARE v_fin DATETIME DEFAULT NULL;
    DECLARE v_estado VARCHAR(20) DEFAULT NULL;
    DECLARE v_otro VARCHAR(10) DEFAULT NULL;
    DECLARE v_msg VARCHAR(120);

    SELECT salida_prevista - INTERVAL 60 MINUTE,
           COALESCE(llegada_real, llegada_prevista) + INTERVAL 45 MINUTE,
           estado
      INTO v_ini, v_fin, v_estado
      FROM vuelo WHERE id_vuelo = p_id_vuelo;

    IF v_estado IS NOT NULL AND v_estado <> 'cancelado' THEN
        -- Se recorren solo los vuelos de ese empleado (indice de la FK id_empleado)
        SELECT v.numero_vuelo INTO v_otro
          FROM tripulacion_vuelo t
          JOIN vuelo v ON v.id_vuelo = t.id_vuelo
         WHERE t.id_empleado = p_id_empleado
           AND t.id_vuelo <> p_id_vuelo
           AND v.estado <> 'cancelado'
           AND v.salida_prevista - INTERVAL 60 MINUTE < v_fin
           AND COALESCE(v.llegada_real, v.llegada_prevista) + INTERVAL 45 MINUTE > v_ini
         LIMIT 1;

        IF v_otro IS NOT NULL THEN
            SET v_msg = CONCAT('Descanso insuficiente: choca con el vuelo ', v_otro);
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
        END IF;
    END IF;
END$$

CREATE TRIGGER trg_tripulacion_bi BEFORE INSERT ON tripulacion_vuelo FOR EACH ROW
BEGIN
    CALL sp_validar_descanso(NEW.id_vuelo, NEW.id_empleado);
END$$

CREATE TRIGGER trg_tripulacion_bu BEFORE UPDATE ON tripulacion_vuelo FOR EACH ROW
BEGIN
    IF NEW.id_vuelo <> OLD.id_vuelo OR NEW.id_empleado <> OLD.id_empleado THEN
        CALL sp_validar_descanso(NEW.id_vuelo, NEW.id_empleado);
    END IF;
END$$

DELIMITER ;

-- ---------------------------------------------------------------------
-- app/backend/sql/01_demo_triggers.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- app/backend/sql/01_demo_triggers.sql
-- Demo de triggers en vivo (página "Demo de triggers" de la app, fase 3).
--
-- sp_demo_trigger(caso) prueba UNA regla de los triggers de sql/01-03:
--   1. START TRANSACTION
--   2. [preparacion] crea sus propios datos de prueba, marcados: códigos que
--      empiezan por '#', matrículas TEST-D*, documentos DEMO-*, año 2030
--   3. [caso:...] lanza la sentencia que el trigger debe rechazar (o aceptar,
--      en el caso 'valido')
--   4. ROLLBACK SIEMPRE, haya error o no. Nada queda en la base.
--   5. Devuelve una fila: caso, paso, resultado, errno, estado_sql, mensaje
--      (el error REAL, leído con GET DIAGNOSTICS).
--
-- Mismo enfoque que sql/99_tests_triggers.sql, pero un caso por llamada y con
-- marcas propias ('#D', TEST-D*) para no chocar con aquel.
--
-- SQL SECURITY DEFINER: se ejecuta con los permisos de quien lo crea (root).
-- Por eso app_rw solo necesita EXECUTE sobre este procedimiento, no INSERT en
-- pais, aeropuerto, billete, mantenimiento...
--
-- Nota: un INSERT deshecho con ROLLBACK no deja filas, pero InnoDB no
-- devuelve los valores de AUTO_INCREMENT que gastó. Los id saltan unos
-- números tras cada demo; los COUNT(*) no cambian.
--
-- CÓMO EJECUTARLO (Workbench, conectado como root, una sola vez):
--   1. File > Open SQL Script... y abre este archivo.
--   2. Ejecuta todo con Ctrl+Shift+Enter.
--   3. Al final verás la tabla de la prueba de 'valido' y los permisos de app_rw.
-- Se puede volver a ejecutar (DROP PROCEDURE IF EXISTS).
-- No toca ningún .sql de sql/ ni ningún trigger existente.
-- =====================================================================
USE aeropuerto;

DROP PROCEDURE IF EXISTS sp_demo_trigger;

DELIMITER $$

CREATE PROCEDURE sp_demo_trigger(IN p_caso VARCHAR(30))
    MODIFIES SQL DATA
    SQL SECURITY DEFINER
    COMMENT 'Demo de la app web: prueba una regla de los triggers y hace siempre ROLLBACK'
BEGIN
    DECLARE v_paso VARCHAR(20) DEFAULT 'validacion';
    DECLARE v_errno INT DEFAULT NULL;
    DECLARE v_sqlstate CHAR(5) DEFAULT NULL;
    DECLARE v_msg VARCHAR(512) DEFAULT NULL;
    DECLARE v_pais, v_apA, v_apB, v_tA, v_tB, v_gA1, v_pA1 INT;
    DECLARE v_aero, v_mod, v_ac1, v_ac2, v_ac3, v_ruta, v_clase INT;
    DECLARE v_p1, v_p2, v_p3, v_res, v_emp INT;
    DECLARE v_v1, v_v2, v_v3, v_v4 INT;

    -- Cualquier error (del trigger, de una FK, de un UNIQUE...): se lee tal cual,
    -- se deshace todo y se devuelve. GET DIAGNOSTICS va primero: ROLLBACK lo borraría.
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1
            v_errno = MYSQL_ERRNO, v_sqlstate = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
        ROLLBACK;
        SELECT p_caso AS caso, v_paso AS paso, 'error' AS resultado,
               v_errno AS errno, v_sqlstate AS estado_sql, v_msg AS mensaje;
    END;

    IF p_caso IS NULL OR p_caso NOT IN ('puerta_ocupada', 'pista_2min', 'aeronave_solapada',
            'aeronave_mantenimiento', 'overbooking', 'billete_vuelo_cancelado',
            'tripulacion_descanso', 'asiento_duplicado', 'valido') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'sp_demo_trigger: caso desconocido';
    END IF;

    START TRANSACTION;
    SET v_paso = 'preparacion';

    -- [preparacion]
    -- Infraestructura propia: pais, dos aeropuertos (A y B), terminal, puerta y pista en A
    INSERT INTO pais (codigo_iso, nombre) VALUES ('#D', 'Pais demo (app)');                    SET v_pais = LAST_INSERT_ID();
    INSERT INTO aeropuerto (codigo_iata, codigo_icao, nombre, ciudad, id_pais, latitud, longitud)
        VALUES ('#D1', '#DM1', 'Demo A', 'Demo A', v_pais, 0, 0);                              SET v_apA = LAST_INSERT_ID();
    INSERT INTO aeropuerto (codigo_iata, codigo_icao, nombre, ciudad, id_pais, latitud, longitud)
        VALUES ('#D2', '#DM2', 'Demo B', 'Demo B', v_pais, 1, 1);                              SET v_apB = LAST_INSERT_ID();
    INSERT INTO terminal (id_aeropuerto, nombre) VALUES (v_apA, 'Demo T-A');                   SET v_tA = LAST_INSERT_ID();
    INSERT INTO puerta_embarque (id_terminal, codigo) VALUES (v_tA, '#A1');                    SET v_gA1 = LAST_INSERT_ID();
    INSERT INTO pista (id_aeropuerto, designacion, longitud_m) VALUES (v_apA, '#09/27', 3000); SET v_pA1 = LAST_INSERT_ID();
    INSERT INTO ruta (id_aeropuerto_origen, id_aeropuerto_destino, distancia_km) VALUES (v_apA, v_apB, 150); SET v_ruta = LAST_INSERT_ID();

    -- Flota: un modelo de 2 plazas y tres aeronaves
    INSERT INTO aerolinea (codigo_iata, nombre, id_pais) VALUES ('#D', 'Aerolinea demo (app)', v_pais); SET v_aero = LAST_INSERT_ID();
    INSERT INTO modelo_aeronave (fabricante, nombre, capacidad_total, autonomia_km)
        VALUES ('DemoFab', 'Demo 2 plazas', 2, 1000);                                          SET v_mod = LAST_INSERT_ID();
    INSERT INTO aeronave (matricula, id_modelo, id_aerolinea) VALUES ('TEST-D1', v_mod, v_aero); SET v_ac1 = LAST_INSERT_ID();
    INSERT INTO aeronave (matricula, id_modelo, id_aerolinea) VALUES ('TEST-D2', v_mod, v_aero); SET v_ac2 = LAST_INSERT_ID();
    INSERT INTO aeronave (matricula, id_modelo, id_aerolinea) VALUES ('TEST-D3', v_mod, v_aero); SET v_ac3 = LAST_INSERT_ID();

    -- #D001: TEST-D1, puerta #A1 y pista #09/27, 2030-01-01 10:00-12:00 (UTC)
    --        ocupa la puerta de 09:15 a 10:10 y la pista a las 10:00
    INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, id_puerta, id_pista, salida_prevista, llegada_prevista)
        VALUES ('#D001', v_ruta, v_ac1, v_gA1, v_pA1, '2030-01-01 10:00', '2030-01-01 12:00');  SET v_v1 = LAST_INSERT_ID();
    -- #D002: TEST-D2, 13:00-14:00, sin puerta ni pista (para el asiento duplicado)
    INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, salida_prevista, llegada_prevista)
        VALUES ('#D002', v_ruta, v_ac2, '2030-01-01 13:00', '2030-01-01 14:00');               SET v_v2 = LAST_INSERT_ID();
    -- #D003: TEST-D3, cancelado (no ocupa nada)
    INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, salida_prevista, llegada_prevista, estado)
        VALUES ('#D003', v_ruta, v_ac3, '2030-01-01 10:00', '2030-01-01 11:00', 'cancelado');  SET v_v3 = LAST_INSERT_ID();
    -- #D004: TEST-D3, 13:44-14:30 (presentación de la tripulación a las 12:44)
    INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, salida_prevista, llegada_prevista)
        VALUES ('#D004', v_ruta, v_ac3, '2030-01-01 13:44', '2030-01-01 14:30');               SET v_v4 = LAST_INSERT_ID();

    -- TEST-D1 en revisión todo el 2 de enero
    INSERT INTO mantenimiento (id_aeronave, tipo, fecha_inicio, fecha_fin)
        VALUES (v_ac1, 'revision demo', '2030-01-02 00:00', '2030-01-03 00:00');

    -- Ventas: #D001 lleno (2 de 2 plazas) y #D002 con el asiento 1A vendido
    INSERT INTO clase_cabina (nombre) VALUES ('demo-#');                                       SET v_clase = LAST_INSERT_ID();
    INSERT INTO pasajero (nombre, apellidos, documento, fecha_nacimiento, id_pais) VALUES ('P1', 'Demo', 'DEMO-001', '1990-01-01', v_pais); SET v_p1 = LAST_INSERT_ID();
    INSERT INTO pasajero (nombre, apellidos, documento, fecha_nacimiento, id_pais) VALUES ('P2', 'Demo', 'DEMO-002', '1990-01-01', v_pais); SET v_p2 = LAST_INSERT_ID();
    INSERT INTO pasajero (nombre, apellidos, documento, fecha_nacimiento, id_pais) VALUES ('P3', 'Demo', 'DEMO-003', '1990-01-01', v_pais); SET v_p3 = LAST_INSERT_ID();
    INSERT INTO reserva (localizador, id_pasajero_titular) VALUES ('#DEMO1', v_p1);            SET v_res = LAST_INSERT_ID();
    INSERT INTO billete (id_reserva, id_pasajero, id_vuelo, id_clase, asiento, precio) VALUES (v_res, v_p1, v_v1, v_clase, '1A', 50);
    INSERT INTO billete (id_reserva, id_pasajero, id_vuelo, id_clase, asiento, precio) VALUES (v_res, v_p2, v_v1, v_clase, '1B', 50);
    INSERT INTO billete (id_reserva, id_pasajero, id_vuelo, id_clase, asiento, precio) VALUES (v_res, v_p1, v_v2, v_clase, '1A', 50);

    -- Tripulación: un piloto de comandante en #D001 (ocupado de 09:00 a 12:45)
    INSERT INTO empleado (nombre, apellidos, rol, licencia, id_aerolinea) VALUES ('E', 'Demo', 'piloto', 'DEMO-LIC-1', v_aero); SET v_emp = LAST_INSERT_ID();
    INSERT INTO tripulacion_vuelo (id_vuelo, id_empleado, funcion) VALUES (v_v1, v_emp, 'comandante');
    -- [/preparacion]

    SET v_paso = 'intento';

    CASE p_caso
        -- [caso:puerta_ocupada]
        WHEN 'puerta_ocupada' THEN   -- 10:30 ocupa la puerta de 09:45 a 10:40; #D001 la tiene hasta 10:10
            INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, id_puerta, salida_prevista, llegada_prevista)
                VALUES ('#D101', v_ruta, v_ac2, v_gA1, '2030-01-01 10:30', '2030-01-01 11:30');
        -- [/caso]
        -- [caso:pista_2min]
        WHEN 'pista_2min' THEN       -- 10:01 por la misma pista que #D001 (10:00)
            INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, id_pista, salida_prevista, llegada_prevista)
                VALUES ('#D102', v_ruta, v_ac2, v_pA1, '2030-01-01 10:01', '2030-01-01 10:50');
        -- [/caso]
        -- [caso:aeronave_solapada]
        WHEN 'aeronave_solapada' THEN   -- TEST-D1 ya vuela #D001 de 10:00 a 12:00
            INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, salida_prevista, llegada_prevista)
                VALUES ('#D103', v_ruta, v_ac1, '2030-01-01 11:00', '2030-01-01 12:30');
        -- [/caso]
        -- [caso:aeronave_mantenimiento]
        WHEN 'aeronave_mantenimiento' THEN   -- TEST-D1 está en revisión el 2 de enero
            INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, salida_prevista, llegada_prevista)
                VALUES ('#D104', v_ruta, v_ac1, '2030-01-02 10:00', '2030-01-02 11:00');
        -- [/caso]
        -- [caso:overbooking]
        WHEN 'overbooking' THEN      -- #D001 tiene 2 billetes y el modelo 2 plazas
            INSERT INTO billete (id_reserva, id_pasajero, id_vuelo, id_clase, asiento, precio)
                VALUES (v_res, v_p3, v_v1, v_clase, '1C', 50);
        -- [/caso]
        -- [caso:billete_vuelo_cancelado]
        WHEN 'billete_vuelo_cancelado' THEN   -- #D003 está cancelado
            INSERT INTO billete (id_reserva, id_pasajero, id_vuelo, id_clase, asiento, precio)
                VALUES (v_res, v_p3, v_v3, v_clase, '2A', 50);
        -- [/caso]
        -- [caso:tripulacion_descanso]
        WHEN 'tripulacion_descanso' THEN   -- se presenta a las 12:44 y sigue ocupado hasta 12:45
            INSERT INTO tripulacion_vuelo (id_vuelo, id_empleado, funcion)
                VALUES (v_v4, v_emp, 'comandante');
        -- [/caso]
        -- [caso:asiento_duplicado]
        WHEN 'asiento_duplicado' THEN   -- el 1A de #D002 ya está vendido (lo rechaza UNIQUE, no un trigger)
            INSERT INTO billete (id_reserva, id_pasajero, id_vuelo, id_clase, asiento, precio)
                VALUES (v_res, v_p2, v_v2, v_clase, '1A', 50);
        -- [/caso]
        -- [caso:valido]
        WHEN 'valido' THEN           -- puerta libre desde 10:15 (#D001 la suelta a las 10:10), pista y aeronave libres
            INSERT INTO vuelo (numero_vuelo, id_ruta, id_aeronave, id_puerta, id_pista, salida_prevista, llegada_prevista)
                VALUES ('#D105', v_ruta, v_ac2, v_gA1, v_pA1, '2030-01-01 11:00', '2030-01-01 12:00');
        -- [/caso]
    END CASE;

    -- Si llega aquí, la sentencia pasó los triggers. Se deshace igualmente.
    ROLLBACK;
    SELECT p_caso AS caso, v_paso AS paso, 'ok' AS resultado,
           NULL AS errno, NULL AS estado_sql, 'La sentencia pasó todas las validaciones (y se deshizo con ROLLBACK)' AS mensaje;
END$$

DELIMITER ;
