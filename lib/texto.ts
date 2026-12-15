/**
 * Algunos nombres llegan de la API con la codificación rota: UTF-8 leído como
 * Latin-1 («CharrupÃ­» en vez de «Charrupí», «LâHuillier» en vez de
 * «L’Huillier»). Esto los repara. Si el texto no tiene esa pinta, o el arreglo
 * no da un UTF-8 válido, se devuelve tal cual.
 */
const ROTO = /[ÃÂâ][\u0080-¿]/;

export function arreglarTexto(t: string): string {
  if (!ROTO.test(t)) return t;
  // Todos los caracteres tienen que entrar en un byte para poder reinterpretarlos.
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) > 0xff) return t;
  const bytes = Uint8Array.from(t, (c) => c.charCodeAt(0));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return t;
  }
}

/** Repara todos los textos de un objeto (la respuesta entera de la API). */
export function arreglarTextos<T>(v: T): T {
  if (typeof v === "string") return arreglarTexto(v) as T;
  if (Array.isArray(v)) return v.map(arreglarTextos) as T;
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = arreglarTextos(x);
    return o as T;
  }
  return v;
}
