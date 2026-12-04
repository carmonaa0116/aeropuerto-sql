#!/usr/bin/env bash
# =====================================================================
# scripts/despliegue/instalar_oracle.sh
# Instala la app del proyecto aeropuerto en una VM Ubuntu 24.04 de Oracle
# Cloud (Always Free): MySQL 8.0 + backend (Node 22) + frontend servido por
# Caddy con HTTPS automático. Ver docs/despliegue.md.
#
# Uso (en la VM, como el usuario ubuntu):
#   bash instalar_oracle.sh <tu-subdominio>.duckdns.org ~/aeropuerto_completo.sql [https://<tu-web>.vercel.app]
#
# El tercer parámetro (opcional) es la URL del frontend en Vercel: se añade a
# FRONTEND_ORIGIN para que el navegador pueda llamar a la API desde esa web.
#
# Se puede volver a ejecutar: lo que ya está hecho se salta o se actualiza.
# =====================================================================
set -euo pipefail

DOMINIO="${1:?Uso: bash instalar_oracle.sh <subdominio>.duckdns.org <volcado.sql>}"
VOLCADO="${2:?Falta la ruta del volcado .sql}"
ORIGEN_VERCEL="${3:-}"
ORIGENES="https://${DOMINIO}${ORIGEN_VERCEL:+,${ORIGEN_VERCEL%/}}"
REPO_URL="https://github.com/carmonaa0116/aeropuerto-sql.git"
REPO_DIR="$HOME/aeropuerto-sql"
WEB_DIR="/var/www/aeropuerto"

[ -f "$VOLCADO" ] || { echo "No encuentro el volcado: $VOLCADO"; exit 1; }

# ---------------------------------------------------------------------
echo "== Claves de los usuarios de la app (nuevas, distintas de las de tu PC)"
# ---------------------------------------------------------------------
read -rsp "Clave para app_ro: " CLAVE_RO; echo
read -rsp "Clave para app_rw: " CLAVE_RW; echo
for c in "$CLAVE_RO" "$CLAVE_RW"; do
  if [ ${#c} -lt 12 ]; then echo "Cada clave necesita al menos 12 caracteres"; exit 1; fi
  case "$c" in *"'"*|*'"'*|*'\'*|*'#'*|*' '*) echo "Las claves no pueden llevar comillas, barras invertidas, # ni espacios"; exit 1;; esac
done
[ "$CLAVE_RO" != "$CLAVE_RW" ] || { echo "Usa dos claves distintas"; exit 1; }

# ---------------------------------------------------------------------
echo "== 1/8 Paquetes del sistema (MySQL 8.0, Caddy, git)"
# ---------------------------------------------------------------------
echo iptables-persistent iptables-persistent/autosave_v4 boolean true | sudo debconf-set-selections
echo iptables-persistent iptables-persistent/autosave_v6 boolean true | sudo debconf-set-selections
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y mysql-server caddy git curl iptables-persistent

# ---------------------------------------------------------------------
echo "== 2/8 Node.js 22"
# ---------------------------------------------------------------------
if ! node -v 2>/dev/null | grep -qE '^v22\.'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node -v

# ---------------------------------------------------------------------
echo "== 3/8 Configuración de MySQL"
# ---------------------------------------------------------------------
# Solo escucha en la propia máquina (no se expone a internet). Sin binlog
# (no hay réplicas) y con un buffer pool en el que cabe la base de datos entera.
sudo tee /etc/mysql/mysql.conf.d/zz-aeropuerto.cnf >/dev/null <<'EOF'
[mysqld]
bind-address        = 127.0.0.1
mysqlx-bind-address = 127.0.0.1
disable_log_bin
innodb_buffer_pool_size = 2G
EOF
sudo systemctl restart mysql

# ---------------------------------------------------------------------
echo "== 4/8 Datos (aeropuerto y aeropuerto_verif, con triggers y procedimientos)"
# ---------------------------------------------------------------------
if sudo mysql -N -e "SHOW DATABASES LIKE 'aeropuerto'" | grep -qx aeropuerto; then
  echo "La base de datos aeropuerto ya existe: no se vuelve a importar"
else
  echo "Importando $VOLCADO (tarda unos minutos)..."
  sudo mysql --default-character-set=utf8mb4 < "$VOLCADO"
fi
sudo mysql -N -e "SELECT CONCAT('vuelo: ', COUNT(*), ' filas') FROM aeropuerto.vuelo"

# ---------------------------------------------------------------------
echo "== 5/8 Usuarios de la app (mismos permisos que app/backend/sql/00_usuarios_app.sql)"
# ---------------------------------------------------------------------
sudo mysql <<SQL
CREATE USER IF NOT EXISTS 'app_ro'@'127.0.0.1' IDENTIFIED BY '${CLAVE_RO}';
CREATE USER IF NOT EXISTS 'app_rw'@'127.0.0.1' IDENTIFIED BY '${CLAVE_RW}';
ALTER USER 'app_ro'@'127.0.0.1' IDENTIFIED BY '${CLAVE_RO}';
ALTER USER 'app_rw'@'127.0.0.1' IDENTIFIED BY '${CLAVE_RW}';
GRANT SELECT ON aeropuerto.*       TO 'app_ro'@'127.0.0.1';
GRANT SELECT ON aeropuerto_verif.* TO 'app_ro'@'127.0.0.1';
GRANT SELECT ON aeropuerto.* TO 'app_rw'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.vuelo             TO 'app_rw'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.empleado          TO 'app_rw'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.pasajero          TO 'app_rw'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.aeronave          TO 'app_rw'@'127.0.0.1';
GRANT INSERT, UPDATE, DELETE ON aeropuerto.tripulacion_vuelo TO 'app_rw'@'127.0.0.1';
GRANT EXECUTE ON PROCEDURE aeropuerto.sp_demo_trigger        TO 'app_rw'@'127.0.0.1';
SQL

# ---------------------------------------------------------------------
echo "== 6/8 Código de la app y compilación del frontend"
# ---------------------------------------------------------------------
if [ -d "$REPO_DIR/.git" ]; then
  git -C "$REPO_DIR" pull --ff-only
else
  git clone "$REPO_URL" "$REPO_DIR"
fi
cd "$REPO_DIR/app"
npm ci --no-audit --no-fund
npm run build --workspace frontend   # sin VITE_API_URL: la API va en el mismo dominio (/api)
sudo rm -rf "$WEB_DIR"
sudo mkdir -p "$(dirname "$WEB_DIR")"
sudo cp -r frontend/dist "$WEB_DIR"

# Variables del backend (el archivo solo lo puede leer este usuario)
( umask 077; cat > backend/.env <<EOF
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=aeropuerto
DB_RO_USER=app_ro
DB_RO_PASSWORD=${CLAVE_RO}
DB_RW_USER=app_rw
DB_RW_PASSWORD=${CLAVE_RW}
PORT=3001
HOST=127.0.0.1
FRONTEND_ORIGIN=${ORIGENES}
SOLO_LECTURA=true
LIMITE_PETICIONES_MIN=300
EOF
)

# ---------------------------------------------------------------------
echo "== 7/8 Servicios: API (systemd) y web con HTTPS (Caddy)"
# ---------------------------------------------------------------------
sudo tee /etc/systemd/system/aeropuerto-api.service >/dev/null <<EOF
[Unit]
Description=API del proyecto aeropuerto
After=network.target mysql.service
Requires=mysql.service

[Service]
User=$USER
WorkingDirectory=$REPO_DIR/app
ExecStart=$(command -v npm) start --workspace backend
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable aeropuerto-api
sudo systemctl restart aeropuerto-api

sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
${DOMINIO} {
	encode gzip

	# API: Express en 127.0.0.1:3001
	handle /api/* {
		reverse_proxy 127.0.0.1:3001
	}

	# Frontend: archivos de Vite; cualquier otra ruta carga index.html (React Router)
	handle {
		root * ${WEB_DIR}
		try_files {path} /index.html
		file_server
	}
}
EOF
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl enable caddy
sudo systemctl restart caddy

# ---------------------------------------------------------------------
echo "== 8/8 Cortafuegos de la VM: abrir 80 y 443"
# ---------------------------------------------------------------------
# Las imágenes de Oracle traen iptables que solo dejan pasar SSH (22): hay que
# abrir 80 (HTTP, para el certificado) y 443 (HTTPS) antes de la regla REJECT.
for puerto in 80 443; do
  if ! sudo iptables -C INPUT -p tcp -m state --state NEW --dport "$puerto" -j ACCEPT 2>/dev/null; then
    linea=$(sudo iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" {print $1; exit}')
    if [ -n "$linea" ]; then
      sudo iptables -I INPUT "$linea" -p tcp -m state --state NEW --dport "$puerto" -j ACCEPT
    else
      sudo iptables -A INPUT -p tcp -m state --state NEW --dport "$puerto" -j ACCEPT
    fi
  fi
done
sudo netfilter-persistent save

# ---------------------------------------------------------------------
echo "== Comprobación"
# ---------------------------------------------------------------------
sleep 5
if curl -fsS http://127.0.0.1:3001/api/salud; then
  echo
  echo "Listo. Abre https://${DOMINIO} (el certificado HTTPS puede tardar un minuto la primera vez)."
else
  echo "La API no responde. Mira el log con: journalctl -u aeropuerto-api -n 50"
  exit 1
fi
