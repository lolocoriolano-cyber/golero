/**
 * Modo Copa de «Picadito»: un cuadro de eliminación directa desde octavos
 * contra clubes de la misma liga sorteados al azar. Los partidos de los demás
 * se simulan; los tuyos los jugás vos contra la computadora. Funciones puras.
 */
import type { ClubElegible } from "./datos";
import type { Dificultad, Opciones } from "./motor";

export type Cruce = { a: ClubElegible; b: ClubElegible; ga: number | null; gb: number | null; ganador: "a" | "b" | null };

export type CopaEstado = {
  liga: string;
  ligaNombre: string;
  yo: ClubElegible;
  color: string;
  porEquipo: 1 | 2;
  dificultad: Dificultad;
  opciones: Opciones;
  rondas: Cruce[][];
  eliminado: boolean;
  campeon: boolean;
};

export const NOMBRE_RONDA = (cruces: number) => (cruces >= 8 ? "Octavos de final" : cruces === 4 ? "Cuartos de final" : cruces === 2 ? "Semifinal" : "Final");

function mezclar<T>(xs: T[], azar: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Arma el cuadro: vos y 15 rivales al azar de tu liga (si la liga tiene menos
 * clubes, el cuadro arranca en cuartos con 8).
 */
export function armarCopa(
  base: Omit<CopaEstado, "rondas" | "eliminado" | "campeon">,
  clubesLiga: ClubElegible[],
  azar: () => number = Math.random,
): CopaEstado {
  const otros = mezclar(clubesLiga.filter((c) => c.id !== base.yo.id), azar);
  const tam = otros.length >= 15 ? 16 : 8;
  const equipos = mezclar([base.yo, ...otros.slice(0, tam - 1)], azar);
  const cruces: Cruce[] = [];
  for (let i = 0; i < equipos.length; i += 2) cruces.push({ a: equipos[i], b: equipos[i + 1], ga: null, gb: null, ganador: null });
  return { ...base, rondas: [cruces], eliminado: false, campeon: false };
}

export const rondaActual = (c: CopaEstado) => c.rondas[c.rondas.length - 1];
export const terminada = (c: CopaEstado) => c.eliminado || c.campeon;

/** Tu cruce en la ronda actual. */
export function miCruce(c: CopaEstado): Cruce | null {
  return rondaActual(c).find((x) => x.a.id === c.yo.id || x.b.id === c.yo.id) ?? null;
}
export const miRival = (c: CopaEstado): ClubElegible | null => {
  const x = miCruce(c);
  return x ? (x.a.id === c.yo.id ? x.b : x.a) : null;
};

/** La final se juega un nivel más difícil. */
export function dificultadDeRonda(c: CopaEstado): Dificultad {
  if (rondaActual(c).length > 1) return c.dificultad;
  return c.dificultad === "facil" ? "normal" : "dificil";
}

/** Un resultado de eliminación directa sin empate, para los partidos de los demás. */
function resultadoSimulado(azar: () => number): [number, number] {
  const ganador = 1 + Math.floor(azar() * 5);
  const perdedor = Math.floor(azar() * ganador);
  return azar() < 0.5 ? [ganador, perdedor] : [perdedor, ganador];
}

/**
 * Anota tu partido (goles a favor y en contra), simula los demás de la ronda
 * y arma la siguiente. Si perdiste, quedás eliminado; si ganaste la final,
 * campeón.
 */
export function cerrarRonda(c: CopaEstado, favor: number, contra: number, azar: () => number = Math.random): CopaEstado {
  if (terminada(c)) return c;
  const ronda = rondaActual(c).map((x) => ({ ...x }));
  for (const x of ronda) {
    const soyA = x.a.id === c.yo.id;
    const soyB = x.b.id === c.yo.id;
    if (soyA || soyB) {
      x.ga = soyA ? favor : contra;
      x.gb = soyA ? contra : favor;
    } else {
      [x.ga, x.gb] = resultadoSimulado(azar);
    }
    // Si hubo empate (no debería, el gol de oro no tiene límite), pasa el que no sos vos al azar.
    x.ganador = x.ga! > x.gb! ? "a" : x.gb! > x.ga! ? "b" : azar() < 0.5 ? "a" : "b";
  }
  const rondas = [...c.rondas.slice(0, -1), ronda];
  const yo = ronda.find((x) => x.a.id === c.yo.id || x.b.id === c.yo.id)!;
  const gane = (yo.ganador === "a" ? yo.a : yo.b).id === c.yo.id;
  if (!gane) return { ...c, rondas, eliminado: true };
  if (ronda.length === 1) return { ...c, rondas, campeon: true };
  const ganadores = ronda.map((x) => (x.ganador === "a" ? x.a : x.b));
  const siguiente: Cruce[] = [];
  for (let i = 0; i < ganadores.length; i += 2) siguiente.push({ a: ganadores[i], b: ganadores[i + 1], ga: null, gb: null, ganador: null });
  return { ...c, rondas: [...rondas, siguiente] };
}
