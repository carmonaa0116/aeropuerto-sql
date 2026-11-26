/**
 * Calidad gráfica adaptativa. El cristal con backdrop-filter sobre nubes en movimiento
 * obliga a recalcular el desenfoque en cada fotograma; en equipos sin GPU eso baja de 60 fps.
 * Se mide el ritmo real de fotogramas poco después de cargar y, si no llega al umbral,
 * se pasa a "ligera" (cristal más opaco y sin blur). Nunca se vuelve a subir en la sesión.
 * Forzar a mano (consola del navegador): localStorage.setItem('aeropuerto.calidad', 'alta' | 'ligera').
 */
const CLAVE = 'aeropuerto.calidad';
const UMBRAL_FPS = 48;

function forzada(): 'alta' | 'ligera' | null {
  try {
    const v = localStorage.getItem(CLAVE);
    return v === 'alta' || v === 'ligera' ? v : null;
  } catch {
    return null;
  }
}

export function aplicarCalidad(c: 'alta' | 'ligera') {
  document.documentElement.dataset.calidad = c;
}

let medida = false; // una sola medición por carga de la app

/** Arranca la medición (una vez). Devuelve una función para cancelarla. */
export function medirCalidad(): () => void {
  const f = forzada();
  if (f) {
    aplicarCalidad(f);
    return () => {};
  }
  if (medida) return () => {};
  if (!document.documentElement.dataset.calidad) aplicarCalidad('alta');
  let raf = 0;
  let inicio = 0;
  let n = 0;
  const espera = window.setTimeout(() => {
    const paso = (t: number) => {
      if (document.hidden) return; // pestaña oculta: no se mide
      if (!inicio) inicio = t;
      n++;
      if (t - inicio < 2000) raf = requestAnimationFrame(paso);
      else {
        medida = true;
        if ((n * 1000) / (t - inicio) < UMBRAL_FPS) aplicarCalidad('ligera');
      }
    };
    raf = requestAnimationFrame(paso);
  }, 1800); // tras la carga y la entrada de la página
  return () => {
    window.clearTimeout(espera);
    cancelAnimationFrame(raf);
  };
}
