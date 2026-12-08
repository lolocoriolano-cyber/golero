/**
 * Reglas y tipos del minijuego, sin nada de base de datos.
 *
 * Está separado a propósito: los formularios corren en el navegador y
 * necesitan estos valores, pero no pueden arrastrar el código que habla con
 * MySQL. Acá no se importa nada del servidor.
 */

export const JUEGO = "resultado";
export const SEGUNDOS = 20;
export const ELO_INICIAL = 1000;

/**
 * Premios y castigos.
 *
 * Están elegidos para que repetir siempre el marcador más común no sea
 * negocio. El 1-0 aparece en el 30% de los partidos fáciles y en el 14% de
 * los medios y difíciles, así que contestar siempre 1-0 da ELO negativo en
 * las tres. Lo verifica scripts/revisar-historicos.ts.
 *
 * Son un primer cálculo: cuando haya jugadas reales conviene revisarlos con
 * los porcentajes de acierto que se vean de verdad.
 */
export const DIFICULTADES = [
  { nivel: 1, nombre: "Fácil", detalle: "Finales muy conocidas", premio: 25, castigo: 15 },
  { nivel: 2, nombre: "Media", detalle: "Finales y partidos de mundial", premio: 45, castigo: 18 },
  { nivel: 3, nombre: "Difícil", detalle: "Partidos sueltos, grupos y liga", premio: 80, castigo: 25 },
] as const;

export const premioDe = (n: number) => DIFICULTADES.find((d) => d.nivel === n)?.premio ?? 25;
export const castigoDe = (n: number) => DIFICULTADES.find((d) => d.nivel === n)?.castigo ?? 15;
export const nombreDificultad = (n: number) => DIFICULTADES.find((d) => d.nivel === n)?.nombre ?? "—";

/** Lo que ve el navegador. No incluye el resultado: eso se queda en el servidor. */
export type PreguntaVisible = {
  rondaId: number;
  equipoA: string;
  equipoB: string;
  competicion: string;
  instancia: string;
  anio: number;
  sede: string | null;
  fecha: string | null;
  dificultad: number;
  /** Milisegundos que quedan según el reloj del servidor. */
  restaMs: number;
};

export type Resolucion = {
  acerto: boolean;
  porTiempo: boolean;
  golesA: number;
  golesB: number;
  equipoA: string;
  equipoB: string;
  competicion: string;
  instancia: string;
  anio: number;
  nota: string | null;
  fuente: string;
  eloDelta: number;
  eloNuevo: number;
};
