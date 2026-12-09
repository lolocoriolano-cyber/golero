/**
 * Reglas de «Fantasy Golero»: armás un equipo eligiendo entre 5 opciones por puesto y obtiene una valoración final y una química. Funciones puras, sin base de datos.
 *
 * Los jugadores, sus puestos y sus partidos como titular son datos reales de
 * las formaciones. La «media» (60 a 99) NO viene de la fuente: la calcula
 * Golero con cuánto juega el jugador y el nivel de su club y su liga.
 */
export type Puesto = "POR" | "DEF" | "MED" | "DEL";
export const PUESTOS: Array<{ id: Puesto; nombre: string; plural: string }> = [
  { id: "POR", nombre: "Portero", plural: "Porteros" },
  { id: "DEF", nombre: "Defensor", plural: "Defensores" },
  { id: "MED", nombre: "Mediocampista", plural: "Mediocampistas" },
  { id: "DEL", nombre: "Delantero", plural: "Delanteros" },
];

/** 11 lugares: 0 portero y después defensores, mediocampistas y delanteros según la formación. El 11 es el DT. */
export const LUGARES = 11;
export const TITULARES = 11;
export const LUGAR_DT = 11;

export type FormacionId = "4-4-2" | "4-3-3" | "3-5-2" | "4-5-1" | "5-3-2";
export const FORMACIONES: Array<{ id: FormacionId; def: number; med: number; del: number }> = [
  { id: "4-4-2", def: 4, med: 4, del: 2 },
  { id: "4-3-3", def: 4, med: 3, del: 3 },
  { id: "3-5-2", def: 3, med: 5, del: 2 },
  { id: "4-5-1", def: 4, med: 5, del: 1 },
  { id: "5-3-2", def: 5, med: 3, del: 2 },
];
export const formacionDe = (id: string | null | undefined) => FORMACIONES.find((f) => f.id === id) ?? FORMACIONES[0];

export function puestoDeLugar(i: number, formacion: string | null | undefined = "4-4-2"): Puesto {
  const f = formacionDe(formacion);
  if (i === 0) return "POR";
  if (i <= f.def) return "DEF";
  if (i <= f.def + f.med) return "MED";
  return "DEL";
}

/** Posición de cada lugar en la cancha, en % (x, y). El arco está abajo. */
export function posiciones(formacion: string | null | undefined): Array<[number, number]> {
  const f = formacionDe(formacion);
  // Cuanto más jugadores en la línea, más se abre hacia las bandas; las
  // líneas de 5 se escalonan un poco (laterales más adelantados) para que
  // las fichas no se pisen.
  const fila = (n: number, y: number): Array<[number, number]> => {
    if (n === 1) return [[50, y]];
    const margen = n >= 5 ? 10 : n === 4 ? 13 : n === 3 ? 20 : 30;
    return Array.from({ length: n }, (_, k) => {
      const x = margen + ((100 - 2 * margen) * k) / (n - 1);
      const borde = k === 0 || k === n - 1;
      return [x, n >= 5 && borde ? y - 5 : y] as [number, number];
    });
  };
  return [[50, 87], ...fila(f.def, 68), ...fila(f.med, 45), ...fila(f.del, 20)];
}

/** Cuántos hay en la línea de cada lugar (para el ancho de las fichas). */
export function anchoDeLinea(i: number, formacion: string | null | undefined): number {
  const f = formacionDe(formacion);
  if (i === 0) return 1;
  if (i <= f.def) return f.def;
  if (i <= f.def + f.med) return f.med;
  return f.del;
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
  /** Zona del club: SA (Sudamérica y resto), EU (Europa). */
  zona?: "SA" | "EU" | "OT";
  /** Liga local del club (slug) y su país, para la química. Vacíos si no se conocen. */
  liga: string;
  pais: string;
};
export type DTElegido = { id: string; nombre: string; pais: string; liga: string; media: number };
/** Las 5 opciones abiertas de cada lugar (la clave es el lugar; el 11 es el DT). Quedan fijas hasta que se elige. */
export type Ofertas = Record<string, Array<Jugador | DTElegido>>;
export type Plantel = { lugares: Array<Jugador | null>; dt: DTElegido | null; ofertas: Ofertas; formacion: FormacionId | null };
export const plantelVacio = (): Plantel => ({ lugares: Array.from({ length: LUGARES }, () => null), dt: null, ofertas: {}, formacion: null });

/** Cuántas opciones se ofrecen por lugar. */
export const OPCIONES = 5;

/** Los buenos salen poco: el peso de una media cae rápido. */
export const pesoMedia = (media: number, base = 60): number => Math.exp(-(media - base) / 10);

/** Elige `n` distintos al azar, con probabilidad proporcional a su peso. */
export function sortear<T>(xs: T[], peso: (x: T) => number, n: number, azar: () => number): T[] {
  const resto = xs.map((x) => ({ x, w: peso(x) }));
  const elegidos: T[] = [];
  while (elegidos.length < n && resto.length) {
    const total = resto.reduce((a, r) => a + r.w, 0);
    let t = azar() * total;
    let k = 0;
    while (k < resto.length - 1 && t >= resto[k].w) {
      t -= resto[k].w;
      k++;
    }
    elegidos.push(resto[k].x);
    resto.splice(k, 1);
  }
  return elegidos;
}

/**
 * Media de 60 a 99. `fuerza` es la fuerza del club (1 a 5,5, la misma que usa
 * la carrera). Si casi no se lo vio jugar, se supone que juega poco.
 */
/** Techo de la media según dónde juega: Europa hasta 94; el resto, hasta 82. */
export const TECHO_MEDIA: Record<string, number> = { EU: 94, SA: 82, OT: 82 };

/** Goles por partido a partir de los cuales un jugador de cada puesto tiene el aporte ofensivo máximo. */
const GOLES_MAX: Record<Puesto, number> = { POR: 1, DEF: 0.15, MED: 0.3, DEL: 0.6 };

/**
 * Media de 60 a 99 (con techo por zona). Combina el nivel del club y la liga,
 * cuánto juega (partidos como titular) y, en los de campo, sus goles por
 * partido. Si casi no se lo vio jugar, se supone que juega poco.
 */
export function mediaDe(fuerza: number, convocatorias: number, titularidades: number, zona: string = "SA", puesto: Puesto = "MED", goles = 0): number {
  const club = Math.max(0, Math.min(1, (fuerza - 1) / 4.5));
  const confianza = Math.min(1, convocatorias / 8);
  const jugo = convocatorias > 0 ? titularidades / convocatorias : 0;
  const rol = jugo * confianza + 0.35 * (1 - confianza);
  const porPartido = titularidades > 0 ? goles / titularidades : 0;
  const ataque = puesto === "POR" ? 0 : Math.max(0, Math.min(1, porPartido / GOLES_MAX[puesto])) * confianza;
  const score = puesto === "POR" ? 0.6 * club + 0.4 * rol : 0.5 * club + 0.3 * rol + 0.2 * ataque;
  const techo = TECHO_MEDIA[zona] ?? 82;
  return Math.max(60, Math.min(techo, Math.round(60 + (techo - 60) * Math.pow(score, 1.1))));
}

const limpio = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * ¿Son el mismo jugador? Las formaciones y los eventos pueden escribir el
 * nombre distinto («L. Messi» y «Lionel Messi»): se compara el apellido y la
 * inicial del nombre.
 */
export function mismoJugador(a: string, b: string): boolean {
  const x = limpio(a);
  const y = limpio(b);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  if (x[x.length - 1] !== y[y.length - 1]) return false;
  return x.length === 1 || y.length === 1 || x[0][0] === y[0][0];
}

// ---------------------------------------------------------------------------
// Química y valoración final
// ---------------------------------------------------------------------------

/**
 * Química de un titular, de 0 a 3 (la del equipo es la suma: hasta 33):
 *  - liga: 1 por cada titular de su misma liga, él incluido (solo, 1; con 2, 2;
 *    con 3 o más, 3);
 *  - club: +1 por cada compañero de su club (hasta +2);
 *  - DT: +1 si el DT es de su misma liga o del país de su club.
 * Se limita a 3.
 */
export function quimicaDe(p: Plantel, i: number): number {
  const j = p.lugares[i];
  if (!j || i >= TITULARES) return 0;
  const otros = p.lugares.slice(0, TITULARES).filter((x, k): x is Jugador => !!x && k !== i);
  const mismoClub = otros.filter((x) => x.teamId === j.teamId).length;
  const mismaLiga = j.liga ? otros.filter((x) => x.liga === j.liga).length + 1 : 0;
  let q = Math.min(3, mismaLiga);
  q += Math.min(2, mismoClub);
  if (p.dt && ((j.liga && p.dt.liga === j.liga) || (j.pais && p.dt.pais === j.pais))) q += 1;
  return Math.min(3, q);
}

export type Resultado = { completo: boolean; titulares: number; quimica: number; media: number; valoracion: number };

/**
 * Valoración final: promedio de (media + química) de los 11 titulares, más un
 * pequeño aporte del DT. La química del equipo es la suma de la de los 11 titulares (hasta 33).
 */
export function evaluar(p: Plantel): Resultado {
  const tit = p.lugares.slice(0, TITULARES);
  const hay = tit.filter(Boolean).length;
  const sumaQ = tit.reduce((a, _, i) => a + quimicaDe(p, i), 0);
  const medias = tit.filter((j): j is Jugador => !!j).map((j) => j.media);
  const media = medias.length ? medias.reduce((a, b) => a + b, 0) / medias.length : 0;
  const conQuimica = medias.length ? (medias.reduce((a, b) => a + b, 0) + sumaQ) / medias.length : 0;
  const bonoDT = p.dt ? (p.dt.media - 70) / 20 : 0;
  return {
    completo: hay === TITULARES && !!p.dt && !!p.formacion,
    titulares: hay,
    quimica: sumaQ,
    media: Math.round(media),
    valoracion: hay ? Math.min(99, Math.round(conQuimica + bonoDT)) : 0,
  };
}
