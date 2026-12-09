/**
 * Equipos históricos para el torneo offline. Solo el nombre, el año y una
 * valoración general que es una estimación de Golero (media + química): no es
 * un dato oficial ni sale de ninguna fuente.
 */
export type Historico = { nombre: string; anio: number; valoracion: number };

export const HISTORICOS: Historico[] = [
  { nombre: "Brasil", anio: 1970, valoracion: 84 },
  { nombre: "Barcelona", anio: 2011, valoracion: 83 },
  { nombre: "Barcelona", anio: 2009, valoracion: 82 },
  { nombre: "España", anio: 2010, valoracion: 81 },
  { nombre: "Real Madrid", anio: 2017, valoracion: 81 },
  { nombre: "Manchester City", anio: 2023, valoracion: 81 },
  { nombre: "Bayern Múnich", anio: 2013, valoracion: 80 },
  { nombre: "Brasil", anio: 2002, valoracion: 80 },
  { nombre: "Milan", anio: 1989, valoracion: 80 },
  { nombre: "Alemania", anio: 2014, valoracion: 79 },
  { nombre: "Argentina", anio: 2022, valoracion: 79 },
  { nombre: "Real Madrid", anio: 2002, valoracion: 79 },
  { nombre: "Argentina", anio: 1986, valoracion: 78 },
  { nombre: "Francia", anio: 1998, valoracion: 78 },
  { nombre: "Milan", anio: 2005, valoracion: 78 },
  { nombre: "Manchester United", anio: 1999, valoracion: 78 },
  { nombre: "Países Bajos", anio: 1974, valoracion: 77 },
  { nombre: "Inter", anio: 2010, valoracion: 77 },
  { nombre: "Liverpool", anio: 2019, valoracion: 77 },
  { nombre: "Ajax", anio: 1995, valoracion: 76 },
  { nombre: "Italia", anio: 2006, valoracion: 75 },
  { nombre: "Alemania", anio: 1990, valoracion: 75 },
  { nombre: "Francia", anio: 2000, valoracion: 75 },
  { nombre: "Italia", anio: 1982, valoracion: 74 },
  { nombre: "Santos", anio: 1962, valoracion: 74 },
  { nombre: "Liverpool", anio: 2005, valoracion: 73 },
  { nombre: "Hungría", anio: 1954, valoracion: 72 },
  { nombre: "Flamengo", anio: 2019, valoracion: 71 },
  { nombre: "Atlético de Madrid", anio: 2014, valoracion: 70 },
  { nombre: "Uruguay", anio: 1950, valoracion: 70 },
  { nombre: "Boca Juniors", anio: 2000, valoracion: 69 },
  { nombre: "River Plate", anio: 1996, valoracion: 69 },
  { nombre: "Chelsea", anio: 2012, valoracion: 69 },
  { nombre: "Portugal", anio: 2016, valoracion: 69 },
  { nombre: "São Paulo", anio: 1993, valoracion: 68 },
  { nombre: "Independiente", anio: 1973, valoracion: 67 },
  { nombre: "Peñarol", anio: 1966, valoracion: 67 },
  { nombre: "Leicester City", anio: 2016, valoracion: 62 },
  { nombre: "Dinamarca", anio: 1992, valoracion: 62 },
  { nombre: "Grecia", anio: 2004, valoracion: 61 },
];
