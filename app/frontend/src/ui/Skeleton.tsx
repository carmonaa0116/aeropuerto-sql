import { cx } from '../lib/cx';

/** Bloques de carga con un brillo suave "de nube". */
export function Skeleton({ lineas = 3, alto, className }: { lineas?: number; alto?: number; className?: string }) {
  if (alto)
    return <div className={cx('esqueleto', className)} style={{ height: alto }} aria-hidden="true" />;
  return (
    <div className={cx('esqueleto-grupo', className)} aria-hidden="true">
      {Array.from({ length: lineas }, (_, i) => (
        <div key={i} className="esqueleto" style={{ width: `${100 - ((i * 17) % 45)}%` }} />
      ))}
    </div>
  );
}
