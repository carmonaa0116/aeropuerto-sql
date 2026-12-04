// =====================================================================
// app/scripts/exportar-respaldo.mjs
// Guarda en app/frontend/src/api/respaldo/ una copia de algunas respuestas
// de la API, para que la web se vea con datos reales aunque no haya API
// (p. ej. el frontend en Vercel). Ver app/frontend/src/api/respaldo/LEEME.md.
//
// Uso, con la app arrancada en otra terminal (npm run dev), desde app/:
//   npm run respaldo
// Otra API: npm run respaldo -- http://127.0.0.1:3001
// =====================================================================
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API = (process.argv[2] ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
const DESTINO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'frontend', 'src', 'api', 'respaldo');

// Mismas rutas que RUTAS_RESPALDO en frontend/src/api/cliente.ts
const RUTAS = {
  '/api/proyecto/cifras': 'cifras',
  '/api/presentacion/salidas': 'salidas',
  '/api/modelo': 'modelo',
  '/api/presentacion/mapa': 'mapa',
  '/api/presentacion/escalas': 'escalas',
  '/api/consultas/q02': 'q02',
  '/api/consultas/q05': 'q05',
};

async function pedir(ruta) {
  const r = await fetch(API + ruta, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(180_000) });
  const cuerpo = await r.json().catch(() => null);
  if (!r.ok || cuerpo === null) throw new Error(`${ruta}: HTTP ${r.status} ${cuerpo?.error ?? ''}`.trim());
  return cuerpo;
}

let salud;
try {
  salud = await pedir('/api/salud');
} catch (e) {
  console.error(`No responde la API en ${API}. Arranca la app (npm run dev) en otra terminal y vuelve a probar.`);
  console.error(String(e.message ?? e));
  process.exit(1);
}
if (salud.demo?.muestra) {
  console.error('Esta API usa la muestra reducida de la base de datos: el respaldo tiene que salir de la base completa.');
  process.exit(1);
}
console.log(`API: ${API} (${salud.servidor} ${salud.version})`);

await mkdir(DESTINO, { recursive: true });
for (const [ruta, nombre] of Object.entries(RUTAS)) {
  const t0 = Date.now();
  const datos = await pedir(ruta);
  // Los marcadores de caché no tienen sentido en una copia guardada
  if (datos && typeof datos === 'object' && 'desdeCache' in datos) datos.desdeCache = false;
  const texto = JSON.stringify(datos);
  await writeFile(path.join(DESTINO, `${nombre}.json`), texto + '\n', 'utf8');
  console.log(`  ${nombre}.json  ${(texto.length / 1024).toFixed(0)} KB  (${Date.now() - t0} ms)`);
}
console.log(`Listo: ${Object.keys(RUTAS).length} archivos en ${path.relative(process.cwd(), DESTINO)}. Súbelos a GitHub para que los use Vercel.`);
