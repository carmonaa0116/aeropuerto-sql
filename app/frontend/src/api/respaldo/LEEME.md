# Respaldo sin conexión

Copias de algunas respuestas de la API sacadas de la base de datos real. El frontend
las usa **solo si la API no responde** (por ejemplo, la web en Vercel sin backend):
número de vuelos del inicio, panel de salidas de Atlanta, modelo ER y el punto 06
de la presentación (mapa de rutas, Q02, Q05 y Q06).

Para regenerarlas, con la app arrancada en local (`npm run dev`), desde `app/`:

```powershell
npm run respaldo
```

La lista de rutas está en `RUTAS_RESPALDO` (`src/api/cliente.ts`) y en `scripts/exportar-respaldo.mjs`.
