/**
 * Equipos históricos para el torneo offline. Solo el nombre, el año y una
 * valoración general que es una estimación de Golero (media + química): no es
 * un dato oficial ni sale de ninguna fuente.
 */
export type Historico = { nombre: string; anio: number; valoracion: number };

const BASE: Historico[] = [
  { nombre: "Brasil", anio: 1970, valoracion: 91 },
  { nombre: "Barcelona", anio: 2011, valoracion: 90 },
  { nombre: "Barcelona", anio: 2009, valoracion: 89 },
  { nombre: "España", anio: 2010, valoracion: 88 },
  { nombre: "Real Madrid", anio: 2017, valoracion: 88 },
  { nombre: "Manchester City", anio: 2023, valoracion: 88 },
  { nombre: "Bayern Múnich", anio: 2013, valoracion: 87 },
  { nombre: "Brasil", anio: 2002, valoracion: 87 },
  { nombre: "Milan", anio: 1989, valoracion: 87 },
  { nombre: "Alemania", anio: 2014, valoracion: 86 },
  { nombre: "Argentina", anio: 2022, valoracion: 86 },
  { nombre: "Real Madrid", anio: 2002, valoracion: 86 },
  { nombre: "Argentina", anio: 1986, valoracion: 85 },
  { nombre: "Francia", anio: 1998, valoracion: 85 },
  { nombre: "Milan", anio: 2005, valoracion: 85 },
  { nombre: "Manchester United", anio: 1999, valoracion: 85 },
  { nombre: "Países Bajos", anio: 1974, valoracion: 84 },
  { nombre: "Inter", anio: 2010, valoracion: 84 },
  { nombre: "Liverpool", anio: 2019, valoracion: 84 },
  { nombre: "Ajax", anio: 1995, valoracion: 83 },
  { nombre: "Italia", anio: 2006, valoracion: 82 },
  { nombre: "Alemania", anio: 1990, valoracion: 82 },
  { nombre: "Francia", anio: 2000, valoracion: 82 },
  { nombre: "Italia", anio: 1982, valoracion: 81 },
  { nombre: "Santos", anio: 1962, valoracion: 81 },
  { nombre: "Liverpool", anio: 2005, valoracion: 80 },
  { nombre: "Hungría", anio: 1954, valoracion: 79 },
  { nombre: "Flamengo", anio: 2019, valoracion: 78 },
  { nombre: "Atlético de Madrid", anio: 2014, valoracion: 77 },
  { nombre: "Uruguay", anio: 1950, valoracion: 77 },
  { nombre: "Boca Juniors", anio: 2000, valoracion: 76 },
  { nombre: "River Plate", anio: 1996, valoracion: 76 },
  { nombre: "Chelsea", anio: 2012, valoracion: 76 },
  { nombre: "Portugal", anio: 2016, valoracion: 76 },
  { nombre: "São Paulo", anio: 1993, valoracion: 75 },
  { nombre: "Independiente", anio: 1973, valoracion: 74 },
  { nombre: "Peñarol", anio: 1966, valoracion: 74 },
  { nombre: "Leicester City", anio: 2016, valoracion: 69 },
  { nombre: "Dinamarca", anio: 1992, valoracion: 69 },
  { nombre: "Grecia", anio: 2004, valoracion: 68 },
];

/**
 * Lo que se usa en el torneo: la estimación con 2 puntos menos, para que los
 * rivales sean un poco más accesibles.
 */
export const AJUSTE_RIVALES = 2;
export const HISTORICOS: Historico[] = BASE.map((h) => ({ ...h, valoracion: h.valoracion - AJUSTE_RIVALES }));
