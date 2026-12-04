# Despliegue online (Railway + Vercel)

La versión online usa **la misma app** que en local, con tres diferencias:

| | Local | Online |
|---|---|---|
| Base de datos | `aeropuerto` completa (597 MB, enero entero) | Muestra del 1 al 11 de enero (245 MB), por el límite de 0,5 GB del plan gratuito de Railway |
| Escrituras | CRUD y asistente simulan y confirman | Solo simulan (transacción + `ROLLBACK`); "confirmar" devuelve 403 |
| Límite de peticiones | No | 300 por minuto y por IP |

Reparto:

- **Railway**: MySQL 8.0 y el backend (Express), unidos por la red privada de Railway.
- **Vercel**: el frontend (React + Vite), que llama al backend con `VITE_API_URL`.

En el plan gratuito de Railway los servicios se duermen tras unos minutos sin visitas: la primera petición tarda unos segundos en despertarlos.

---

## 0. Antes de empezar

1. La muestra `aeropuerto_demo` ya existe en tu MySQL local (`sql/90_reducir_para_demo.sql`).
2. Sube a GitHub los cambios de la app: `git add .`, `git commit`, `git push`.

En PowerShell, deja preparada la ruta de MySQL para todos los comandos:

```powershell
$bin = "C:\Program Files\MySQL\MySQL Server 8.0\bin"
```

## 1. MySQL en Railway

1. Entra en [railway.com](https://railway.com) con tu cuenta de GitHub.
2. **New Project → Database → MySQL**.
3. En el servicio **MySQL → Settings**:
   - **Source Image**: cámbiala a `mysql:8.0` (la plantilla trae una 9.x; tu proyecto es MySQL 8).
   - **Custom Start Command**: deja el de la plantilla y añade el último parámetro (registro de rehacer de 32 MB en vez de 100 MB, para ahorrar disco):

     ```
     docker-entrypoint.sh mysqld --innodb-use-native-aio=0 --disable-log-bin --performance_schema=0 --innodb-redo-log-capacity=33554432
     ```
4. Despliega los cambios. Como la plantilla ya arrancó una vez con la 9.x, MySQL 8.0 no puede abrir ese volumen (no se puede bajar de versión): en el volumen del servicio usa **Wipe Volume** (todavía está vacío) para que la 8.0 lo cree de cero. Espera a que el servicio esté en verde y en sus logs salga `ready for connections` con versión 8.0.
5. En **MySQL → Connect → Public Network** apunta el host (`xxxx.proxy.rlwy.net`), el puerto y la contraseña de root (variable `MYSQL_ROOT_PASSWORD`). Solo se usan para cargar los datos desde tu PC.

```powershell
$rh = "xxxx.proxy.rlwy.net"   # host público de Railway
$rp = "12345"                 # puerto público de Railway
```

## 2. Cargar los datos

**2.1 Volcados en tu PC** (la muestra sin triggers y los resultados de la verificación):

```powershell
& "$bin\mysqldump.exe" -u root -p --single-transaction --skip-triggers --set-gtid-purged=OFF aeropuerto_demo --result-file="$HOME\Desktop\aeropuerto_demo.sql"
& "$bin\mysqldump.exe" -u root -p --single-transaction --set-gtid-purged=OFF aeropuerto_verif --result-file="$HOME\Desktop\aeropuerto_verif.sql"
```

**2.2 Bases de datos en Railway** (te pide la contraseña de root de Railway):

```powershell
& "$bin\mysql.exe" -h $rh -P $rp -u root -p -e "CREATE DATABASE aeropuerto CHARACTER SET utf8mb4; CREATE DATABASE aeropuerto_verif CHARACTER SET utf8mb4;"
```

**2.3 Importar** (la primera tarda varios minutos):

```powershell
& "$bin\mysql.exe" -h $rh -P $rp -u root -p --default-character-set=utf8mb4 aeropuerto -e "source C:/Users/aleja/Desktop/aeropuerto_demo.sql"
& "$bin\mysql.exe" -h $rh -P $rp -u root -p --default-character-set=utf8mb4 aeropuerto_verif -e "source C:/Users/aleja/Desktop/aeropuerto_verif.sql"
```

La página de Calidad muestra los resultados de `verificar_aeropuerto.sql` sobre la base **completa** (los de tu PC).

**2.4 Triggers, procedimientos y usuarios de la app:**

```powershell
& "$bin\mysql.exe" -h $rh -P $rp -u root -p --default-character-set=utf8mb4 -e "source C:/Users/aleja/Desktop/Ironhack/sql-aeropuerto/sql/despliegue/01_objetos.sql"

# Copia el script de usuarios al escritorio, pon dos claves NUEVAS y largas, ejecútalo y bórralo
Copy-Item "sql\despliegue\02_usuarios.sql" "$HOME\Desktop\usuarios_railway.sql"
notepad "$HOME\Desktop\usuarios_railway.sql"
& "$bin\mysql.exe" -h $rh -P $rp -u root -p -e "source C:/Users/aleja/Desktop/usuarios_railway.sql"
Remove-Item "$HOME\Desktop\usuarios_railway.sql"
```

Guarda las dos claves: van en las variables del backend.

**2.5 Comprobar el tamaño** (debe quedar holgado por debajo de 500 MB):

```powershell
& "$bin\mysql.exe" -h $rh -P $rp -u root -p -e "SELECT table_schema, ROUND(SUM(data_length + index_length)/1024/1024) AS mb FROM information_schema.tables WHERE table_schema IN ('aeropuerto','aeropuerto_verif') GROUP BY table_schema;"
```

## 3. Backend en Railway

1. En el mismo proyecto: **New → GitHub Repo → aeropuerto-sql**.
2. En **Variables** del nuevo servicio (con **Raw Editor** puedes pegarlas de golpe):

   ```
   RAILWAY_DOCKERFILE_PATH=app/backend/Dockerfile
   DB_HOST=${{MySQL.MYSQLHOST}}
   DB_PORT=${{MySQL.MYSQLPORT}}
   DB_NAME=aeropuerto
   DB_RO_USER=app_ro
   DB_RO_PASSWORD=<clave de app_ro del paso 2.4>
   DB_RW_USER=app_rw
   DB_RW_PASSWORD=<clave de app_rw del paso 2.4>
   PORT=3001
   HOST=0.0.0.0
   SOLO_LECTURA=true
   DATOS_HASTA=2026-01-11
   LIMITE_PETICIONES_MIN=300
   FRONTEND_ORIGIN=http://localhost:5173
   ```

   (`FRONTEND_ORIGIN` se cambia en el paso 5, cuando tengas la URL de Vercel.)
3. **Settings → Networking → Generate Domain**, puerto `3001`. Te da una URL tipo `https://aeropuerto-sql-production.up.railway.app`.
4. Comprueba que responde: abre `https://<tu-backend>.up.railway.app/api/salud`. Debe salir algo como
   `{"ok":true,"servidor":"MySQL","version":"8.0.x","demo":{"soloLectura":true,"muestra":true,...}}`.

En los logs del despliegue verás `[api] Modo SOLO_LECTURA` y `[db] Conectado como app_ro`.

## 4. Frontend en Vercel

1. Entra en [vercel.com](https://vercel.com) con GitHub: **Add New → Project → aeropuerto-sql → Import**.
2. **Root Directory**: `app/frontend`. **Framework Preset**: Vite.
3. **Environment Variables**: `VITE_API_URL` = la URL del backend del paso 3 (sin `/api` al final).
4. **Deploy**. Te da una URL tipo `https://aeropuerto-sql.vercel.app`.

`app/frontend/vercel.json` hace que recargar rutas como `/consultas/q06` no dé 404.

## 5. Unir los dos

1. En Railway, en el backend, cambia `FRONTEND_ORIGIN` por la URL de Vercel (sin barra final). Railway redespliega solo.
2. Abre la URL de Vercel. En la cabecera tiene que salir **MySQL 8.0.x** y **Demo online · 1-11 ene · solo lectura**.
3. Pon el enlace en el README del repo y en LinkedIn.

## Si algo falla

| Síntoma | Causa probable |
|---|---|
| "Sin conexión con la API o MySQL" y en la consola del navegador un error de CORS | `FRONTEND_ORIGIN` no coincide exactamente con la URL de Vercel |
| "No se puede contactar con la API" al entrar tras un rato | Los servicios estaban dormidos: recarga a los pocos segundos |
| `/api/salud` da 503 con "MySQL rechazó el usuario" | Clave distinta entre `02_usuarios.sql` y las variables de Railway |
| La app dejó de funcionar a mitad de mes | Se acabó el crédito gratuito del mes (1 $). Mira **Usage** en Railway; vuelve el mes siguiente |
| Error de disco lleno en MySQL | La muestra es demasiado grande: repite el recorte con `@porcentaje` más bajo |

## Coste

- Los primeros 30 días, prueba de Railway con 5 $ de crédito.
- Después, plan Free: 1 $ de uso al mes, sin tarjeta. Los servicios solo gastan mientras están despiertos.
- Vercel Hobby: gratis para proyectos personales.

Revisa **Usage** en Railway la primera semana para ver si el dólar mensual llega.
