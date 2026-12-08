/**
 * Misiones: siempre de acertar. Son datos puros (sin base) para que las use
 * también el navegador. Los números son un primer cálculo: un juego de
 * opciones cuesta 1 ficha por pregunta, así que las misiones devuelven un poco
 * menos de lo que se gasta en cumplirlas, y suman más a quien juega seguido.
 */

export type Medida = "acertadas" | "racha" | "escudos" | "victorias";

export type Mision = {
  id: string;
  periodo: "dia" | "semana";
  titulo: string;
  detalle: string;
  meta: number;
  fichas: number;
  medida: Medida;
};

export const MISIONES: Mision[] = [
  { id: "d-acertar-3", periodo: "dia", titulo: "Calentamiento", detalle: "Acertá 3 preguntas en los minijuegos.", meta: 3, fichas: 1, medida: "acertadas" },
  { id: "d-acertar-10", periodo: "dia", titulo: "Buen día de juego", detalle: "Acertá 10 preguntas en los minijuegos.", meta: 10, fichas: 2, medida: "acertadas" },
  { id: "d-racha-4", periodo: "dia", titulo: "En racha", detalle: "Acertá 4 preguntas seguidas, sin fallar ni quedarte sin tiempo.", meta: 4, fichas: 3, medida: "racha" },
  { id: "d-escudos-5", periodo: "dia", titulo: "Ojo de águila", detalle: "Acertá 5 escudos en desafíos con amigos.", meta: 5, fichas: 2, medida: "escudos" },
  { id: "d-victoria", periodo: "dia", titulo: "Campeón del día", detalle: "Ganá un desafío de escudos contra un amigo.", meta: 1, fichas: 2, medida: "victorias" },
  { id: "s-acertar-50", periodo: "semana", titulo: "Maratón", detalle: "Acertá 50 preguntas en los minijuegos esta semana.", meta: 50, fichas: 5, medida: "acertadas" },
  { id: "s-victorias-3", periodo: "semana", titulo: "Rey de la semana", detalle: "Ganá 3 desafíos de escudos esta semana.", meta: 3, fichas: 5, medida: "victorias" },
];

export const misionPorId = (id: string) => MISIONES.find((m) => m.id === id);

/** La racha más larga de aciertos seguidos en una lista ya ordenada por hora. */
export function rachaMaxima(aciertos: boolean[]): number {
  let mejor = 0;
  let actual = 0;
  for (const a of aciertos) {
    actual = a ? actual + 1 : 0;
    if (actual > mejor) mejor = actual;
  }
  return mejor;
}
