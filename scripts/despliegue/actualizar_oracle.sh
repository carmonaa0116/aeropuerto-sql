#!/usr/bin/env bash
# =====================================================================
# scripts/despliegue/actualizar_oracle.sh
# Publica en la VM de Oracle los últimos cambios que hayas subido a GitHub.
# Uso (en la VM): bash ~/aeropuerto-sql/scripts/despliegue/actualizar_oracle.sh
# No toca la base de datos ni el archivo backend/.env.
# =====================================================================
set -euo pipefail

REPO_DIR="$HOME/aeropuerto-sql"
WEB_DIR="/var/www/aeropuerto"

git -C "$REPO_DIR" pull --ff-only
cd "$REPO_DIR/app"
npm ci --no-audit --no-fund
npm run build --workspace frontend
sudo rm -rf "$WEB_DIR"
sudo cp -r frontend/dist "$WEB_DIR"
sudo systemctl restart aeropuerto-api

sleep 5
curl -fsS http://127.0.0.1:3001/api/salud && echo && echo "Actualizado."
