import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { BACKEND_ROOT } from './paths.js';

dotenv.config({ path: path.join(BACKEND_ROOT, '.env') });

const esquema = z.object({
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_NAME: z.string().default('aeropuerto'),
  DB_RO_USER: z.string().default('app_ro'),
  DB_RO_PASSWORD: z.string().min(1, 'Falta DB_RO_PASSWORD en app/backend/.env'),
  DB_RW_USER: z.string().default('app_rw'),
  DB_RW_PASSWORD: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(3001),
  // En local solo 127.0.0.1; en Railway hace falta 0.0.0.0 para recibir peticiones
  HOST: z.string().default('127.0.0.1'),
  // Uno o varios orígenes separados por comas (p. ej. la URL de Vercel)
  FRONTEND_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((t) => t.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)),

  // ---- Versión online (demo pública) ----
  // true: el CRUD y el asistente solo simulan (siempre ROLLBACK); "confirmar" devuelve 403
  SOLO_LECTURA: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  // Último día con vuelos en la base de datos (la muestra online llega al 2026-01-11)
  DATOS_HASTA: z
    .string()
    .regex(/^2026-01-(0[1-9]|[12]\d|3[01])$/, 'Formato 2026-01-DD')
    .default('2026-01-31'),
  // Peticiones por minuto y por IP a la API (0 = sin límite, lo normal en local)
  LIMITE_PETICIONES_MIN: z.coerce.number().int().min(0).default(0),
});

const resultado = esquema.safeParse(process.env);
if (!resultado.success) {
  // Solo se muestran los nombres de las variables, nunca sus valores
  const faltan = resultado.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  ');
  console.error(`[config] Configuración incompleta en app/backend/.env:\n  ${faltan}`);
  console.error('[config] Copia app/backend/.env.example como .env y rellénalo.');
  process.exit(1);
}

export const config = resultado.data;
