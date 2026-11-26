import { useQuery } from '@tanstack/react-query';
import { getJson } from '../../api/cliente';
import type { RespuestaCalidad, RespuestaCifras, RespuestaConsulta, RespuestaEscalas, RespuestaMapa, RespuestaSalidas } from '../../api/tipos';

/**
 * Datos en vivo de la presentación. Usan las MISMAS claves de caché que las páginas
 * de la app (cifras, calidad, consulta q03), así no se repiten consultas al navegar.
 */
export function useCifras() {
  return useQuery({
    queryKey: ['cifras'],
    queryFn: ({ signal }) => getJson<RespuestaCifras>('/api/proyecto/cifras', signal),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useCalidad() {
  return useQuery({
    queryKey: ['calidad'],
    queryFn: ({ signal }) => getJson<RespuestaCalidad>('/api/calidad', signal),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Q03 sin parámetros (es la misma entrada de caché que /consultas/q03). */
export function useQ03() {
  return useConsulta('q03');
}

/** Una consulta con sus parámetros por defecto (misma entrada de caché que /consultas/:id). */
export function useConsulta(id: string, activa = true) {
  return useQuery({
    queryKey: ['consulta', id, ''],
    queryFn: ({ signal }) => getJson<RespuestaConsulta>(`/api/consultas/${id}`, signal),
    staleTime: 60_000,
    retry: false,
    enabled: activa,
  });
}

/** Panel de salidas de 01 · El proyecto (vuelos reales de ATL el 15-01-2026). */
export function useSalidas() {
  return useQuery({
    queryKey: ['presentacion', 'salidas'],
    queryFn: ({ signal }) => getJson<RespuestaSalidas>('/api/presentacion/salidas', signal),
    staleTime: 30 * 60_000,
    retry: false,
  });
}

/** Red de rutas con vuelos (mapa de 06 · Las consultas). */
export function useMapa(activa = true) {
  return useQuery({
    queryKey: ['presentacion', 'mapa'],
    queryFn: ({ signal }) => getJson<RespuestaMapa>('/api/presentacion/mapa', signal),
    staleTime: 60 * 60_000,
    retry: false,
    enabled: activa,
  });
}

/** Q06 con los tramos resueltos (origen → escala → destino). */
export function useEscalas(activa = true) {
  return useQuery({
    queryKey: ['presentacion', 'escalas'],
    queryFn: ({ signal }) => getJson<RespuestaEscalas>('/api/presentacion/escalas', signal),
    staleTime: 10 * 60_000,
    retry: false,
    enabled: activa,
  });
}

/** Filas en vivo de una tabla (o el respaldo de contenido.ts si la API no ha respondido). */
export function filasDe(c: RespuestaCifras | undefined, tabla: string, respaldo: number): number {
  const v = c?.tablas.find((t) => t.tabla === tabla)?.filas;
  return typeof v === 'number' ? v : respaldo;
}

export const formato = (n: number, dec = 0) =>
  new Intl.NumberFormat('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' } as Intl.NumberFormatOptions).format(n);
