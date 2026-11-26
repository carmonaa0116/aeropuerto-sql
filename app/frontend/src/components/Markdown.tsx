import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Repo público: los enlaces relativos del README (app/README.md, docs/...) apuntan a GitHub. */
export const REPO_GITHUB = 'https://github.com/carmonaa0116/aeropuerto-sql';
const REPO_RAW = 'https://raw.githubusercontent.com/carmonaa0116/aeropuerto-sql/HEAD';

/** Ruta del repo de un enlace relativo, conservando el #ancla (y la ?consulta). */
function rutaRepo(href: string, base: string): { ruta: string; resto: string } {
  const u = new URL(href, `https://x/${base}`);
  return { ruta: u.pathname.slice(1), resto: u.search + u.hash };
}

function resolver(href: string, base: string): string {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const { ruta, resto } = rutaRepo(href, base);
  return `${REPO_GITHUB}/blob/HEAD/${ruta}${resto}`;
}

/** Imágenes relativas del README (capturas de docs/capturas/): se sirven en bruto desde el repo. */
function resolverImagen(src: string, base: string): string {
  if (/^(https?:|data:)/.test(src)) return src;
  return `${REPO_RAW}/${rutaRepo(src, base).ruta}`;
}

/**
 * Pinta markdown del repo (README.md, docs/*.md) con tablas GFM.
 * skipHtml: el HTML incrustado (p. ej. los comentarios <!-- CAPTURA n --> del README) no se pinta,
 * así que no hay riesgo de inyectar marcado.
 * `base` = carpeta del archivo dentro del repo ("" para el README, "docs/" para docs).
 */
export function Markdown({ md, base = '' }: { md: string; base?: string }) {
  const componentes: Components = {
    a: ({ href = '', children }) => {
      const url = resolver(href, base);
      const externo = /^https?:/.test(url);
      return (
        <a href={url} {...(externo ? { target: '_blank', rel: 'noreferrer' } : {})}>
          {children}
        </a>
      );
    },
    img: ({ src = '', alt = '' }) => (
      <img src={resolverImagen(String(src), base)} alt={alt} loading="lazy" className="md-img" />
    ),
    table: ({ children }) => (
      <div className="tabla-envoltura md-tabla">
        <table className="datos">{children}</table>
      </div>
    ),
  };
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={componentes} skipHtml>
        {md}
      </ReactMarkdown>
    </div>
  );
}
