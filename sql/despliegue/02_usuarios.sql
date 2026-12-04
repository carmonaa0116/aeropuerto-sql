-- =====================================================================
-- sql/despliegue/02_usuarios.sql
-- Usuarios de la app en la base de datos online (Railway), con los mismos
-- permisos mínimos que app/backend/sql/00_usuarios_app.sql.
--
-- Diferencia con el de local: el host es '%' porque el backend se conecta
-- desde otro contenedor de Railway, no desde 127.0.0.1.
--
-- ANTES DE EJECUTARLO: sustituye CAMBIA_CLAVE_RO y CAMBIA_CLAVE_RW por dos
-- claves largas y distintas de las de tu PC. No guardes el archivo con las
-- claves (que no acaben en GitHub): ponlas solo en las variables de Railway.
--
-- Ejecutar después de 01_objetos.sql (sp_demo_trigger tiene que existir).
-- =====================================================================

USE aeropuerto;

CREATE USER IF NOT EXISTS 'app_ro'@'%' IDENTIFIED BY 'CAMBIA_CLAVE_RO';
CREATE USER IF NOT EXISTS 'app_rw'@'%' IDENTIFIED BY 'CAMBIA_CLAVE_RW';
ALTER USER 'app_ro'@'%' IDENTIFIED BY 'CAMBIA_CLAVE_RO';
ALTER USER 'app_rw'@'%' IDENTIFIED BY 'CAMBIA_CLAVE_RW';

-- ---------------- app_ro: solo lectura ----------------
GRANT SELECT ON aeropuerto.*       TO 'app_ro'@'%';
GRANT SELECT ON aeropuerto_verif.* TO 'app_ro'@'%';

-- ---------------- app_rw: escritura mínima ----------------
-- Con SOLO_LECTURA=true el backend solo deja simular (transacción + ROLLBACK),
-- pero las simulaciones necesitan estos permisos para ejecutar el INSERT/UPDATE/DELETE.
GRANT SELECT ON aeropuerto.* TO 'app_rw'@'%';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.vuelo             TO 'app_rw'@'%';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.empleado          TO 'app_rw'@'%';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.pasajero          TO 'app_rw'@'%';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.aeronave          TO 'app_rw'@'%';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.tripulacion_vuelo TO 'app_rw'@'%';
GRANT EXECUTE ON PROCEDURE aeropuerto.sp_demo_trigger        TO 'app_rw'@'%';

-- ---------------- comprobación ----------------
SHOW GRANTS FOR 'app_ro'@'%';
SHOW GRANTS FOR 'app_rw'@'%';
