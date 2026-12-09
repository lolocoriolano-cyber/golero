/** Fichas que gana quien acierta el resultado exacto de un partido. */
export const PREMIO_PREDICCION = 3;
export const GOLES_MAX = 20;

export const golesValidos = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= GOLES_MAX;
