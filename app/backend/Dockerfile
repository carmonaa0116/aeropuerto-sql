# Imagen del backend para Railway (ver docs/despliegue.md).
# Se construye desde la RAÍZ del repo (RAILWAY_DOCKERFILE_PATH=app/backend/Dockerfile)
# porque el backend lee README.md, sql/ y docs/ para las páginas de inicio,
# consultas, calidad y rendimiento.
FROM node:22-alpine

WORKDIR /repo/app

# 1. Dependencias (capa en caché mientras no cambien los package.json)
COPY app/package.json app/package-lock.json ./
COPY app/backend/package.json ./backend/
COPY app/frontend/package.json ./frontend/
RUN npm ci --workspace backend --include=dev --no-audit --no-fund

# 2. Archivos del repo que usa el backend y su código
COPY README.md /repo/README.md
COPY sql /repo/sql
COPY docs /repo/docs
COPY app/backend ./backend

ENV NODE_ENV=production
CMD ["npm", "start", "--workspace", "backend"]
