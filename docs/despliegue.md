# Despliegue online gratuito (Oracle Cloud Always Free)

Toda la app vive en **una máquina virtual gratuita de Oracle**:

- **MySQL 8.0** con la base de datos **completa** (21 tablas, triggers y procedimientos).
- **Backend** (Express) como servicio del sistema.
- **Frontend** (React) servido por **Caddy**, que además pone el HTTPS gratis (Let's Encrypt).
- Dirección pública gratis con **DuckDNS**: `https://<tu-nombre>.duckdns.org`.

La versión online va en **solo lectura**: el CRUD y el asistente simulan (transacción + `ROLLBACK`) pero no guardan, y hay un límite de 300 peticiones por minuto por IP. MySQL no se expone a internet: solo lo ve el backend, dentro de la máquina.

---

## Reglas para que sea 100 % gratis

1. **No pulses nunca "Upgrade" ni "Pay As You Go".** Con la cuenta gratuita Oracle no puede cobrarte; la tarjeta es solo para verificar tu identidad.
2. **Una sola máquina, `VM.Standard.A1.Flex` con 2 OCPU y 12 GB.** Si pasas de 2 OCPU / 12 GB en total, al acabar la prueba de 30 días Oracle borra las máquinas ARM.
3. **Crea solo cosas con la etiqueta "Always Free-eligible".** Durante los primeros 30 días hay 300 $ de crédito y la consola deja crear cosas de pago; no te las cobran, pero desaparecen al acabar la prueba.
4. **Guarda el volcado de la base de datos en tu PC.** Oracle puede **parar** las máquinas gratuitas que pasen 7 días casi sin uso (CPU, red y memoria por debajo del 20 %). Si pasa, la vuelves a arrancar desde la consola (**Instances → Start**).

---

## 1. Crear la cuenta de Oracle

1. Ve a [oracle.com/cloud/free](https://www.oracle.com/cloud/free/) → **Start for free**.
2. **Home Region**: elige **Spain Central (Madrid)**. No se puede cambiar después y las máquinas gratuitas solo se crean en ella.
3. Completa el registro (móvil y tarjeta para verificación). Puede aparecer una retención temporal pequeña que se devuelve.
4. Espera el email de que la cuenta está lista y entra en la consola.

## 2. Aviso de gasto (por si acaso)

1. Menú ☰ → **Billing & Cost Management → Budgets → Create Budget**.
2. **Target**: el compartimento raíz (toda la cuenta). **Amount**: `1`.
3. Añade una **alerta** de tipo **Actual Spend**, al **100 %**, con tu email.

Solo avisa (no corta nada). Si un día llega ese email, es que algo creado no es gratis: bórralo.

## 3. Crear la máquina virtual

Menú ☰ → **Compute → Instances → Create instance**:

| Campo | Valor |
|---|---|
| Name | `aeropuerto` |
| Image | **Change image → Ubuntu → Canonical Ubuntu 24.04** (la normal, no "Minimal") |
| Shape | **Change shape → Ampere → VM.Standard.A1.Flex**, **2 OCPUs**, **12 GB** de memoria |
| Networking | **Create new virtual cloud network** + **Create new public subnet**, con **Automatically assign public IPv4 address** activado |
| Add SSH keys | **Generate a key pair for me** → **Download private key** (guárdala, no se puede volver a descargar) |
| Boot volume | Déjalo por defecto (50 GB; el límite gratuito es 200 GB) |

Pulsa **Create** y espera a que pase a **Running**. Apunta la **Public IP address**.

Si sale **"Out of host capacity"**: no quedan máquinas gratuitas libres en ese momento. Prueba otro **Availability domain** en el mismo formulario o vuelve a intentarlo más tarde (a veces lleva varios intentos).

## 4. Abrir los puertos web (80 y 443) en Oracle

En la página de la instancia: enlace de la **Subnet** → pestaña **Security** → **Default Security List** → **Security rules** → **Add Ingress Rules**. Crea dos reglas:

| Source CIDR | IP Protocol | Destination Port Range |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

(El cortafuegos interno de la máquina lo abre el script del paso 8.)

## 5. Dirección gratis con DuckDNS

1. Entra en [duckdns.org](https://www.duckdns.org) con tu cuenta de GitHub.
2. Crea un subdominio, por ejemplo `aeropuerto-alejandro`.
3. En **current ip** pega la IP pública de la máquina y pulsa **update ip**.

Tu web será `https://aeropuerto-alejandro.duckdns.org`.

## 6. Subir los cambios a GitHub

En tu PC, en la carpeta del proyecto:

```powershell
git add .
git commit -m "App: despliegue en Oracle Cloud"
git push
```

El script del paso 8 descarga la app desde GitHub, así que tiene que estar subida.

## 7. Clave SSH y volcado de la base de datos (en tu PC)

```powershell
$bin = "C:\Program Files\MySQL\MySQL Server 8.0\bin"
$ip  = "123.45.67.89"                              # IP pública de la máquina
$key = "$HOME\.ssh\oracle_aeropuerto.key"

# Clave SSH: moverla y dejarla solo para tu usuario (si no, ssh la rechaza)
New-Item -ItemType Directory -Force "$HOME\.ssh" | Out-Null
Move-Item "$HOME\Downloads\ssh-key-*.key" $key
icacls $key /inheritance:r
icacls $key /grant:r "$($env:USERNAME):(R)"

# Volcado completo: datos, triggers, procedimientos y resultados de la verificación
& "$bin\mysqldump.exe" -u root -p --single-transaction --routines --triggers --set-gtid-purged=OFF --databases aeropuerto aeropuerto_verif --result-file="$HOME\Desktop\aeropuerto_completo.sql"

# Comprimir y subir a la máquina (la primera vez ssh pregunta si confías en ella: escribe yes)
cd "$HOME\Desktop"
tar -czf aeropuerto_completo.tar.gz aeropuerto_completo.sql
scp -i $key aeropuerto_completo.tar.gz "ubuntu@${ip}:~"
```

## 8. Instalar todo en la máquina

```powershell
ssh -i $key "ubuntu@$ip"
```

Ya dentro de la máquina (Linux):

```bash
tar -xzf aeropuerto_completo.tar.gz
git clone https://github.com/carmonaa0116/aeropuerto-sql.git
bash aeropuerto-sql/scripts/despliegue/instalar_oracle.sh aeropuerto-alejandro.duckdns.org ~/aeropuerto_completo.sql https://aeropuerto-sql.vercel.app
```

(El último parámetro es la web de Vercel del paso 10: deja que el navegador llame a la API desde ella. Si no vas a usar Vercel, quítalo.)

El script te pide **dos claves nuevas** (para `app_ro` y `app_rw`; mínimo 12 caracteres, sin comillas, `#`, espacios ni barras invertidas) y hace el resto, en unos 10-15 minutos:

1. Instala MySQL 8.0, Caddy, git y Node 22.
2. Configura MySQL para que solo escuche dentro de la máquina.
3. Importa la base de datos completa.
4. Crea los usuarios de la app con permisos mínimos.
5. Descarga la app, compila el frontend y escribe `backend/.env`.
6. Deja la API como servicio (`aeropuerto-api`) y configura Caddy con HTTPS.
7. Abre los puertos 80 y 443 del cortafuegos de la máquina.

Al final muestra la respuesta de `/api/salud`. Abre `https://aeropuerto-alejandro.duckdns.org`: en la cabecera debe salir **MySQL 8.0.x** y **Demo online · solo lectura**. El certificado HTTPS puede tardar un minuto la primera vez.

Después puedes borrar el volcado de la máquina: `rm ~/aeropuerto_completo.sql ~/aeropuerto_completo.tar.gz` (consérvalo en tu PC).

## 9. Publicar cambios más adelante

Sube los cambios a GitHub (`git push`) y en la máquina:

```bash
bash ~/aeropuerto-sql/scripts/despliegue/actualizar_oracle.sh
```

No toca la base de datos ni las claves.

## 10. La web también en Vercel (opcional)

La máquina de Oracle ya sirve la web completa en `https://<tu-nombre>.duckdns.org`. Si además la quieres en `https://aeropuerto-sql.vercel.app`, el frontend se publica en Vercel y llama a la API de Oracle.

El proyecto `aeropuerto-sql` de Vercel ya está configurado: **Root Directory** `app/frontend`, Vite, Node 22 y producción pública (la protección de Vercel solo se aplica a las vistas previas). Falta:

1. En Vercel → proyecto **aeropuerto-sql → Settings → Environment Variables**, añade `VITE_API_URL` = `https://aeropuerto-alejandro.duckdns.org` (sin barra final) para **Production** y **Preview**.
2. **Deployments → ⋯ → Redeploy** del último despliegue (las variables `VITE_` se meten al compilar).
3. Si instalaste Oracle sin el tercer parámetro, en la máquina edita `~/aeropuerto-sql/app/backend/.env`, añade la URL de Vercel a `FRONTEND_ORIGIN` separada por una coma y reinicia la API:

   ```bash
   nano ~/aeropuerto-sql/app/backend/.env     # FRONTEND_ORIGIN=https://aeropuerto-alejandro.duckdns.org,https://aeropuerto-sql.vercel.app
   sudo systemctl restart aeropuerto-api
   ```

Mientras Oracle no esté listo, la web de Vercel carga pero muestra «Sin conexión con la API o MySQL».

---

## Si algo falla

| Síntoma | Qué hacer |
|---|---|
| `ssh` dice "UNPROTECTED PRIVATE KEY FILE" | Repite los dos comandos `icacls` del paso 7 |
| `ssh` no conecta (timeout) | Comprueba que la máquina está **Running** y que usas la IP pública |
| La web no carga y el script terminó bien | Revisa las reglas del paso 4 y que DuckDNS tiene la IP correcta |
| Error de certificado en el navegador | Espera unos minutos; si sigue, `sudo journalctl -u caddy -n 50` |
| "Sin conexión con la API o MySQL" | `sudo systemctl status aeropuerto-api` y `journalctl -u aeropuerto-api -n 50` |
| Lo mismo, pero solo en la web de Vercel | Falta `VITE_API_URL` (y redesplegar) o la URL de Vercel en `FRONTEND_ORIGIN` |
| Email de Oracle sobre máquinas inactivas | Si la paran, arráncala en **Instances → Start**; todo vuelve solo |
| Oracle borró la máquina | Crea otra (pasos 3-5 y 7-8) con el volcado de tu PC |

Comandos útiles dentro de la máquina:

```bash
sudo systemctl restart aeropuerto-api      # reiniciar la API
journalctl -u aeropuerto-api -f            # ver el log de la API en directo
sudo mysql aeropuerto                      # entrar en MySQL como root
```
