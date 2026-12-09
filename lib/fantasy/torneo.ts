/**
 * Torneo offline: 2 partidos de fase inicial (clasificás con 3 puntos o más)
 * y después octavos, cuartos, semifinal y final contra equipos históricos.
 * Funciones puras con el azar inyectado. El resultado sale de la diferencia
 * de valoración, con mucho de suerte: nunca está todo definido.
 */
import { HISTORICOS, type Historico } from "./historicos";

export type Azar = () => number;
export type Fase = "inicial" | "octavos" | "cuartos" | "semifinal" | "final";
export const FASES: Fase[] = ["inicial", "inicial", "octavos", "cuartos", "semifinal", "final"];
export const NOMBRE_FASE: Record<Fase, string> = { inicial: "Fase inicial", octavos: "Octavos de final", cuartos: "Cuartos de final", semifinal: "Semifinal", final: "Final" };

export type Partido = {
  fase: Fase;
  rival: Historico;
  yo: number;
  ellos: number;
  /** Penales (yo, ellos), si hubo empate en eliminación directa. */
  penales: [number, number] | null;
  gane: boolean;
};

export type Torneo = {
  /** Valoración del equipo al empezar: queda fija durante el torneo. */
  valoracion: number;
  rivales: Historico[];
  partidos: Partido[];
  /** Puntos de la fase inicial. */
  puntos: number;
  terminado: boolean;
  /** Cómo terminó: «Campeón», «Eliminado en cuartos de final»… */
  resultado: string | null;
  campeon: boolean;
};

export function poisson(media: number, azar: Azar): number {
  const L = Math.exp(-media);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= azar();
  } while (p > L && k < 12);
  return k - 1;
}

/** Goles de cada lado: más valoración, más chances, pero hay sorpresas. */
export function jugar(miVal: number, suVal: number, azar: Azar): [number, number] {
  const dif = miVal - suVal;
  return [poisson(1.35 * Math.exp(dif / 16), azar), poisson(1.35 * Math.exp(-dif / 16), azar)];
}

/** Tanda de penales: se inclina un poco hacia el más fuerte. */
export function penales(miVal: number, suVal: number, azar: Azar): [number, number] {
  const p = 0.5 + Math.max(-0.1, Math.min(0.1, (miVal - suVal) / 100));
  let yo = 0;
  let ellos = 0;
  for (let i = 0; i < 5; i++) {
    if (azar() < 0.76 + (p - 0.5)) yo++;
    if (azar() < 0.76 - (p - 0.5)) ellos++;
  }
  while (yo === ellos) {
    if (azar() < 0.76 + (p - 0.5)) yo++;
    if (azar() < 0.76 - (p - 0.5)) ellos++;
  }
  return [yo, ellos];
}

const BANDAS: Record<Fase, [number, number]> = {
  inicial: [0, 0.45],
  octavos: [0.25, 0.55],
  cuartos: [0.45, 0.75],
  semifinal: [0.65, 0.9],
  final: [0.85, 1],
};

/** Arma los 6 rivales: dos de fase inicial y uno por cada ronda, de menos a más difíciles. */
export function elegirRivales(azar: Azar, pool: Historico[] = HISTORICOS): Historico[] {
  const orden = [...pool].sort((a, b) => a.valoracion - b.valoracion);
  const usados = new Set<Historico>();
  return FASES.map((f) => {
    const [a, b] = BANDAS[f];
    const desde = Math.floor(a * orden.length);
    const hasta = Math.max(desde + 1, Math.ceil(b * orden.length));
    let cand = orden.slice(desde, hasta).filter((h) => !usados.has(h));
    if (cand.length === 0) cand = orden.filter((h) => !usados.has(h));
    const h = cand[Math.floor(azar() * cand.length)];
    usados.add(h);
    return h;
  });
}

export function torneoNuevo(valoracion: number, azar: Azar): Torneo {
  return { valoracion, rivales: elegirRivales(azar), partidos: [], puntos: 0, terminado: false, resultado: null, campeon: false };
}

/** Juega el próximo partido y devuelve el torneo actualizado. */
export function siguiente(t: Torneo, azar: Azar): Torneo {
  if (t.terminado) return t;
  const i = t.partidos.length;
  const fase = FASES[i];
  const rival = t.rivales[i];
  const [yo, ellos] = jugar(t.valoracion, rival.valoracion, azar);
  const sig: Torneo = { ...t, partidos: [...t.partidos] };

  if (fase === "inicial") {
    sig.puntos += yo > ellos ? 3 : yo === ellos ? 1 : 0;
    sig.partidos.push({ fase, rival, yo, ellos, penales: null, gane: yo > ellos });
    if (sig.partidos.length === 2 && sig.puntos < 3) {
      sig.terminado = true;
      sig.resultado = "Eliminado en la fase inicial";
    }
    return sig;
  }

  let pen: [number, number] | null = null;
  let gane = yo > ellos;
  if (yo === ellos) {
    pen = penales(t.valoracion, rival.valoracion, azar);
    gane = pen[0] > pen[1];
  }
  sig.partidos.push({ fase, rival, yo, ellos, penales: pen, gane });
  if (!gane) {
    sig.terminado = true;
    sig.resultado = `Eliminado en ${fase === "final" ? "la final" : NOMBRE_FASE[fase].toLowerCase()}`;
  } else if (fase === "final") {
    sig.terminado = true;
    sig.campeon = true;
    sig.resultado = "Campeón";
  }
  return sig;
}

/** Cuántas rondas pasó (para el ranking): 0 si cayó en la fase inicial, 5 si fue campeón. */
export function rondasGanadas(t: Torneo): number {
  if (t.campeon) return 5;
  const ganadasEliminatoria = t.partidos.filter((p) => p.fase !== "inicial" && p.gane).length;
  const paso = t.partidos.filter((p) => p.fase === "inicial").length === 2 && t.puntos >= 3;
  return paso ? 1 + ganadasEliminatoria : 0;
}
