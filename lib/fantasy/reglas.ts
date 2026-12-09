/**
 * Reglas de «Fantasy Golero». Funciones puras, sin base de datos.
 *
 * Los jugadores, sus puestos y sus partidos como titular son datos reales de
 * las formaciones. La «media» (60 a 99) NO viene de la fuente: la calcula
 * Golero con cuánto juega el jugador y el nivel de su club y su liga.
 */
export const PRESUPUESTO = 1000; // en décimas de millón: 100,0 M
export const MINUTOS_FINAL_EVENTOS = 150;

export type Puesto = "POR" | "DEF" | "MED" | "DEL";
export const PUESTOS: Array<{ id: Puesto; nombre: string; plural: string }> = [
  { id: "POR", nombre: "Portero", plural: "Porteros" },
  { id: "DEF", nombre: "Defensor", plural: "Defensores" },
  { id: "MED", nombre: "Mediocampista", plural: "Mediocampistas" },
  { id: "DEL", nombre: "Delantero", plural: "Delanteros" },
];

/** 17 lugares: 0 portero, 1-4 defensores, 5-8 mediocampistas, 9-10 delanteros (4-4-2) y 11-16 banco. */
export const LUGARES = 17;
export const TITULARES = 11;
export function puestoDeLugar(i: number): Puesto | "BAN" {
  if (i === 0) return "POR";
  if (i <= 4) return "DEF";
  if (i <= 8) return "MED";
  if (i <= 10) return "DEL";
  return "BAN";
}

/** El puesto que informa la fuente («Goalkeeper», «Defender»…), o null si no se reconoce. */
export function puestoDe(p: string | null | undefined): Puesto | null {
  const t = (p ?? "").trim().toLowerCase();
  if (t.startsWith("goalkeeper")) return "POR";
  if (t.startsWith("defender")) return "DEF";
  if (t.startsWith("midfielder")) return "MED";
  if (t.startsWith("forward") || t.startsWith("attacker")) return "DEL";
  return null;
}

export type Jugador = {
  playerId: number;
  teamId: number;
  nombre: string;
  equipo: string;
  escudo: string | null;
  puesto: Puesto;
  media: number;
  /** Lo que costó, en décimas de millón. */
  precio: number;
  /** Desde cuándo suma puntos (ISO): compra o pase a titular. */
  desde: string;
};
export type Plantel = Array<Jugador | null>;
export const plantelVacio = (): Plantel => Array.from({ length: LUGARES }, () => null);

/**
 * Media de 60 a 99. `fuerza` es la fuerza del club (1 a 5,5, la misma que usa
 * la carrera). Si casi no se lo vio jugar, se supone que juega poco.
 */
export function mediaDe(fuerza: number, convocatorias: number, titularidades: number): number {
  const club = Math.max(0, Math.min(1, (fuerza - 1) / 4.5));
  const confianza = Math.min(1, convocatorias / 8);
  const jugo = convocatorias > 0 ? titularidades / convocatorias : 0;
  const rol = jugo * confianza + 0.35 * (1 - confianza);
  const score = 0.6 * club + 0.4 * rol;
  return Math.max(60, Math.min(99, Math.round(60 + 37 * score)));
}

/** Precio en décimas de millón: sube rápido con la media (0,3 M a 60; unos 24 M a 99). */
export function precioDe(media: number): number {
  const m = Math.max(60, Math.min(99, media));
  return Math.round(3 + Math.pow((m - 59) / 40, 3) * 240);
}

export const millones = (d: number): string => `${(d / 10).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} M`;

export const gastado = (p: Plantel): number => p.reduce((a, j) => a + (j?.precio ?? 0), 0);
export const disponible = (p: Plantel): number => PRESUPUESTO - gastado(p);

/** Dónde entra un jugador nuevo: su puesto en los titulares y, si está lleno, el banco. */
export function lugarLibre(p: Plantel, puesto: Puesto): number | null {
  for (let i = 0; i < TITULARES; i++) if (puestoDeLugar(i) === puesto && !p[i]) return i;
  for (let i = TITULARES; i < LUGARES; i++) if (!p[i]) return i;
  return null;
}

/** ¿Puede ir `j` al lugar `i`? Los titulares exigen su puesto; el banco acepta cualquiera. */
export function entraEn(j: Jugador, i: number): boolean {
  const pl = puestoDeLugar(i);
  return pl === "BAN" || pl === j.puesto;
}

// ---------------------------------------------------------------------------
// Puntos por partido
// ---------------------------------------------------------------------------

export type DatosPartido = {
  /** Fue titular. */
  titular: boolean;
  /** Entró desde el banco. */
  entro: boolean;
  goles: number;
  asistencias: number;
  amarillas: number;
  rojas: number;
  golesEnContra: number;
  penalesErrados: number;
  /** Goles que recibió su equipo. */
  recibidos: number;
};

const PUNTOS_GOL: Record<Puesto, number> = { POR: 6, DEF: 6, MED: 5, DEL: 4 };

export function puntosPartido(puesto: Puesto, d: DatosPartido): number {
  if (!d.titular && !d.entro) return 0;
  let p = d.titular ? 2 : 1;
  p += d.goles * PUNTOS_GOL[puesto];
  p += d.asistencias * 3;
  if (d.titular && d.recibidos === 0) p += puesto === "POR" || puesto === "DEF" ? 4 : puesto === "MED" ? 1 : 0;
  p -= d.amarillas;
  p -= d.rojas * 3;
  p -= d.golesEnContra * 2;
  p -= d.penalesErrados * 2;
  return p;
}

const limpio = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * ¿Son el mismo jugador? Los nombres de las formaciones y los de los eventos
 * pueden venir escritos distinto («L. Messi» y «Lionel Messi»): se compara el
 * apellido y la inicial del nombre.
 */
export function mismoJugador(a: string, b: string): boolean {
  const x = limpio(a);
  const y = limpio(b);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  if (x[x.length - 1] !== y[y.length - 1]) return false;
  return x.length === 1 || y.length === 1 || x[0][0] === y[0][0];
}
