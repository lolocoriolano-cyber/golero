/**
 * La fuente manda los minutos de descuento como «45+3» y se guardaban como
 * el número 453 (se perdía el «+»). Ningún partido llega a 130 minutos, así
 * que un valor mayor es siempre base + descuento pegados.
 */
const BASES = [45, 90, 105, 120];

/** Separa un minuto guardado en base y descuento. */
export function partirMinuto(m: number): { base: number; extra: number } {
  if (m <= 130) return { base: m, extra: 0 };
  const s = String(m);
  for (const b of BASES) {
    const resto = s.startsWith(String(b)) ? s.slice(String(b).length) : "";
    if (resto && Number(resto) > 0 && Number(resto) < 30) return { base: b, extra: Number(resto) };
  }
  return { base: m, extra: 0 };
}

/** «45+3'» para mostrar. */
export function textoMinuto(m: number | null): string {
  if (m === null) return "–";
  const { base, extra } = partirMinuto(m);
  return extra ? `${base}+${extra}'` : `${base}'`;
}

/** Valor para ordenar: el descuento va después de la base. */
export const ordenMinuto = (m: number | null): number => {
  if (m === null) return -1;
  const { base, extra } = partirMinuto(m);
  return base + extra / 100;
};
