import { Router } from 'express';
import { config } from '../config.js';
import { infoServidor } from '../db.js';
import { DIA_MAX, DIA_MIN, esMuestra } from '../queries/registro.js';

export const rutasSalud = Router();

// Estado de la conexión: la usa la cabecera de la app para mostrar "conectado a MySQL 8.0.x"
rutasSalud.get('/', async (_req, res) => {
  const info = await infoServidor();
  res.json({
    ok: true,
    servidor: info.esMariaDB ? 'MariaDB' : 'MySQL',
    version: info.version,
    // Versión online: muestra de la base de datos y/o escrituras desactivadas (null en local)
    demo: esMuestra() || config.SOLO_LECTURA ? { soloLectura: config.SOLO_LECTURA, muestra: esMuestra(), desde: DIA_MIN, hasta: DIA_MAX } : null,
  });
});
