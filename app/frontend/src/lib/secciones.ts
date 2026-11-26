/**
 * Secciones de la app en el orden del menú. Es la única fuente de:
 * - la navegación (lateral en escritorio, píldora inferior en móvil),
 * - las migas numeradas ("02 · Consultas"),
 * - la "altitud" del cielo (índice de la sección en el menú).
 */
export interface Seccion {
  ruta: string;
  titulo: string;
  corto: string; // etiqueta de la píldora móvil
}

export const SECCIONES: Seccion[] = [
  { ruta: '/', titulo: 'Proyecto', corto: 'Inicio' },
  { ruta: '/consultas', titulo: 'Consultas', corto: 'Consultas' },
  { ruta: '/modelo', titulo: 'Modelo ER', corto: 'Modelo' },
  { ruta: '/calidad', titulo: 'Calidad de datos', corto: 'Calidad' },
  { ruta: '/rendimiento', titulo: 'Rendimiento e índices', corto: 'Rendimiento' },
  { ruta: '/triggers', titulo: 'Triggers en vivo', corto: 'Triggers' },
  { ruta: '/explorador', titulo: 'Explorador de tablas', corto: 'Explorador' },
  { ruta: '/crud', titulo: 'CRUD', corto: 'CRUD' },
  { ruta: '/asistente', titulo: 'Asistente de vuelos', corto: 'Asistente' },
];

/** Índice de la sección de una ruta (-1 si no es ninguna: 404). */
export function indiceSeccion(pathname: string): number {
  if (pathname === '/' || pathname === '' || pathname === '/readme') return 0; // el README cuelga de "Proyecto"

  return SECCIONES.findIndex((s, i) => i > 0 && (pathname === s.ruta || pathname.startsWith(s.ruta + '/')));
}

/** "02" para el índice 1. */
export const numeroSeccion = (i: number) => String(i + 1).padStart(2, '0');

/**
 * Clave de "tramo" para decidir si cruza un avión: cambia al pasar de sección o de
 * consulta, pero no al cambiar de tabla dentro del explorador (sería un avión por clic).
 */
export function claveTramo(pathname: string): string {
  const partes = pathname.split('/').filter(Boolean);
  if (partes[0] === 'consultas') return partes.slice(0, 2).join('/');
  return partes[0] ?? '';
}
