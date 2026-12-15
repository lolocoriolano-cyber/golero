/**
 * Partidos en los que la API manda los penales y las formaciones con local y
 * visitante al revés que el propio partido. Pasó en la final del Clausura 2026
 * (River 0-0 Rosario Central): la API decía «Penales 2-4» con River de local,
 * pero River ganó 4-2 (fuentes: El Gráfico, Infobae, EFE). Acá se dan vuelta
 * para que el sitio no muestre otro campeón.
 */
export const PARTIDOS_INVERTIDOS = new Set<number>([1407961562]);

/** «2-4» → «4-2». */
export function darVueltaPenales(texto: string | null): string | null {
  if (!texto) return texto;
  const m = /^\s*(\d+)\s*([-:])\s*(\d+)\s*$/.exec(texto);
  return m ? `${m[3]}${m[2]}${m[1]}` : texto;
}
