/**
 * Reglas de «Carrera de futbolista». Funciones puras, sin base de datos y con
 * el azar inyectado, para poder probarlas solas.
 *
 * Es un juego: los clubes son reales (salen de las tablas de la base), pero
 * los goles y la valoración de tu jugador se simulan. No son datos de nadie.
 *
 * Fuerza de un club: número de 1 (equipo flojo de la B) a 5,5 (arriba de las
 * mejores ligas). Sale de la liga (base) y del puesto en la tabla (hasta +1).
 * La valoración del jugador se traduce a la fuerza de club que le corresponde:
 * 60 → 1,0 y 99 → 5,5. Jugar en un club mucho más fuerte que tu nivel te deja
 * en el banco (menos goles y se crece menos); mucho más flojo, no te hace
 * crecer.
 */

import { finalNueva, jugar as jugarFinal, opcionesDe, type Final } from "./finales";

export const EDAD_INICIAL = 16;
export const EDAD_RETIRO = 36;
export const VALORACION_INICIAL = 60;
export const VALORACION_MAX = 99;
/** Desde esta edad se ofrecen más clubes. */
export const EDAD_MAS_CLUBES = 18;

export type Azar = () => number;

export type Posicion = "delantero" | "mediocampista" | "defensor" | "portero";
export const POSICIONES: Array<{ id: Posicion; nombre: string; dorsal: number }> = [
  { id: "delantero", nombre: "Delantero", dorsal: 9 },
  { id: "mediocampista", nombre: "Mediocampista", dorsal: 8 },
  { id: "defensor", nombre: "Defensor", dorsal: 4 },
  { id: "portero", nombre: "Portero", dorsal: 1 },
];

export type Confederacion = "CONMEBOL" | "UEFA" | "OTRA";
export type Pais = { nombre: string; conf: Confederacion; fuerza: number };

/** Países para elegir. La fuerza (2 a 5) pesa en las chances de la selección. */
export const PAISES: Pais[] = [
  { nombre: "Argentina", conf: "CONMEBOL", fuerza: 5 },
  { nombre: "Brasil", conf: "CONMEBOL", fuerza: 5 },
  { nombre: "Uruguay", conf: "CONMEBOL", fuerza: 4 },
  { nombre: "Colombia", conf: "CONMEBOL", fuerza: 4 },
  { nombre: "Ecuador", conf: "CONMEBOL", fuerza: 3 },
  { nombre: "Chile", conf: "CONMEBOL", fuerza: 3 },
  { nombre: "Paraguay", conf: "CONMEBOL", fuerza: 3 },
  { nombre: "Perú", conf: "CONMEBOL", fuerza: 2.5 },
  { nombre: "Venezuela", conf: "CONMEBOL", fuerza: 2.5 },
  { nombre: "Bolivia", conf: "CONMEBOL", fuerza: 2 },
  { nombre: "Francia", conf: "UEFA", fuerza: 5 },
  { nombre: "España", conf: "UEFA", fuerza: 5 },
  { nombre: "Inglaterra", conf: "UEFA", fuerza: 5 },
  { nombre: "Alemania", conf: "UEFA", fuerza: 5 },
  { nombre: "Portugal", conf: "UEFA", fuerza: 5 },
  { nombre: "Italia", conf: "UEFA", fuerza: 4.5 },
  { nombre: "Países Bajos", conf: "UEFA", fuerza: 4.5 },
  { nombre: "Bélgica", conf: "UEFA", fuerza: 4 },
  { nombre: "Croacia", conf: "UEFA", fuerza: 4 },
  { nombre: "Dinamarca", conf: "UEFA", fuerza: 3 },
  { nombre: "Suiza", conf: "UEFA", fuerza: 3 },
  { nombre: "Polonia", conf: "UEFA", fuerza: 3 },
  { nombre: "México", conf: "OTRA", fuerza: 3.5 },
  { nombre: "Estados Unidos", conf: "OTRA", fuerza: 3 },
  { nombre: "Marruecos", conf: "OTRA", fuerza: 4 },
  { nombre: "Senegal", conf: "OTRA", fuerza: 3.5 },
  { nombre: "Japón", conf: "OTRA", fuerza: 3.5 },
  { nombre: "Corea del Sur", conf: "OTRA", fuerza: 3 },
];
export const paisDe = (nombre: string): Pais => PAISES.find((p) => p.nombre === nombre) ?? PAISES[0];

export type Perfil = { pais: string; posicion: Posicion; dorsal: number };

/** Valida lo que llega del formulario de inicio. */
export function perfilValido(p: { pais?: unknown; posicion?: unknown; dorsal?: unknown }): Perfil | null {
  const pais = PAISES.find((x) => x.nombre === p.pais);
  const posicion = POSICIONES.find((x) => x.id === p.posicion);
  const dorsal = Number(p.dorsal);
  if (!pais || !posicion || !Number.isInteger(dorsal) || dorsal < 1 || dorsal > 99) return null;
  return { pais: pais.nombre, posicion: posicion.id, dorsal };
}

/** Zona del club: de dónde salen las copas que puede jugar. */
export type Zona = "SA" | "EU" | "OT";

export type ClubBase = {
  id: number;
  /** País del club (el de su liga local), en español; vacío si no se sabe. */
  pais: string;
  nombre: string;
  escudo: string | null;
  liga: string;
  slug: string;
  zona: Zona;
  /** 0 = último de su tabla, 1 = primero. */
  q: number;
  fuerza: number;
};
export type Oferta = ClubBase & { anios: 1 | 2 | 3 };

export type TrofeoClave = "liga" | "champions" | "europa" | "libertadores" | "sudamericana" | "mundial" | "continental";
export const TROFEOS: Array<{ id: TrofeoClave; nombre: string }> = [
  { id: "liga", nombre: "Ligas" },
  { id: "champions", nombre: "Champions League" },
  { id: "europa", nombre: "Europa League" },
  { id: "libertadores", nombre: "Copa Libertadores" },
  { id: "sudamericana", nombre: "Copa Sudamericana" },
  { id: "mundial", nombre: "Copa del Mundo" },
  { id: "continental", nombre: "Copa América / Eurocopa" },
];
export type PremioClave = "balon" | "bota" | "guante";

export type Temporada = {
  edad: number;
  anio: number;
  club: string;
  escudo: string | null;
  liga: string;
  goles: number;
  asist: number;
  salvadas: number;
  vallas: number;
  antes: number;
  despues: number;
  nota: string | null;
  trofeos: string[];
  premios: string[];
  /** «Mundial: Campeón», «Copa América: Semifinales»… */
  seleccion: string | null;
  golesSel: number;
};

export type Carrera = {
  perfil: Perfil;
  edad: number;
  valoracion: number;
  goles: number;
  asist: number;
  salvadas: number;
  vallas: number;
  golesSel: number;
  maxima: number;
  clubes: number;
  trofeos: Record<TrofeoClave, number>;
  premios: Record<PremioClave, number>;
  historia: Temporada[];
  ofertas: Oferta[] | null;
  terminada: boolean;
  /** Si no hay clubes del país elegido, se avisa de dónde salen las ofertas. */
  aviso?: string | null;
  /** Una final en juego que espera tu jugada: la temporada queda en pausa. */
  pendiente?: Pendiente | null;
  /** Lo que pasó en la última final que se terminó, para mostrarlo una vez. */
  ultimaFinal?: Final | null;
  /** El club del contrato que acaba de terminar y si te dejan quedarte. */
  clubActual?: ClubBase | null;
  renovacion?: Renovacion | null;
};

/** Quedarse en el club al terminar el contrato: solo si rendiste en el último año. */
export type Renovacion = { puede: boolean; anios: 1 | 2 | 3; motivo: string | null };

/**
 * Mal rendimiento = en el último año bajó tu valoración, o casi no aportaste
 * (menos de 5 goles + asistencias en un jugador de campo, menos de 5 vallas
 * invictas en un portero). Con mal rendimiento el club no te renueva.
 */
export function renovacionDe(c: Carrera, azar: Azar): Renovacion {
  const ultimo = c.historia[c.historia.length - 1];
  const anios = (Math.floor(azar() * 3) + 1) as 1 | 2 | 3;
  if (!ultimo) return { puede: false, anios, motivo: null };
  const portero = c.perfil.posicion === "portero";
  if (ultimo.despues < ultimo.antes) {
    return { puede: false, anios, motivo: `Tu valoración bajó de ${ultimo.antes} a ${ultimo.despues}: ${ultimo.club} no te renueva y tenés que irte.` };
  }
  if (portero ? ultimo.vallas < 5 : ultimo.goles + ultimo.asist < 5) {
    return {
      puede: false,
      anios,
      motivo: portero
        ? `Solo ${ultimo.vallas} vallas invictas en el último año: ${ultimo.club} no te renueva y tenés que irte.`
        : `Solo ${ultimo.goles + ultimo.asist} goles y asistencias en el último año: ${ultimo.club} no te renueva y tenés que irte.`,
    };
  }
  return { puede: true, anios, motivo: null };
}

/** La temporada en pausa por una (o dos) finales que dependen de vos. */
export type Pendiente = {
  oferta: Oferta;
  /** Qué año del contrato es (0, 1 o 2). */
  anio: number;
  parcial: ResultadoTemporada;
  finales: Final[];
  /** Cuál de las finales se está jugando. */
  actual: number;
};

/** El año del calendario de cada edad: la carrera arranca en 2026. */
export const ANIO_INICIAL = 2026;
export const anioDe = (edad: number) => ANIO_INICIAL + (edad - EDAD_INICIAL);
/** Valoración mínima para que te convoquen a la selección. */
export const VALORACION_SELECCION = 83;

/** Fuerza base por liga (slug de lib/site.ts). Lo que no figura vale 2. */
export const FUERZA_LIGA: Record<string, number> = {
  "primera-nacional": 1,
  "primera-b-metropolitana": 0.8,
  "brasileirao-serie-b": 1.2,
  championship: 1.5,
  "laliga-2": 1.3,
  "serie-b": 1.3,
  "2-bundesliga": 1.3,
  "ligue-2": 1.2,
  "liga-portugal-2": 1.1,
  "eerste-divisie": 1.1,
  "segunda-uruguay": 1,
  "primera-b-chile": 1,
  "primera-b-colombia": 1,
  "liga-uruguaya": 2,
  "liga-chilena": 2,
  "liga-colombiana": 2,
  "liga-paraguaya": 2,
  "liga-peruana": 2,
  "liga-ecuatoriana": 2,
  "liga-boliviana": 2,
  "liga-venezolana": 2,
  "liga-profesional-argentina": 3,
  brasileirao: 3,
  mls: 3,
  "ligue-1": 4,
  "serie-a": 4,
  bundesliga: 4,
  "premier-league": 4.5,
  laliga: 4.5,
  // Torneos con clubes de varios países: sirven para sumar equipos de otras ligas.
  "champions-league": 4.2,
  "europa-league": 3.6,
  "copa-libertadores": 3.2,
  "copa-sudamericana": 2.6,
};

/** Segundas divisiones: no juegan copas continentales. */
export const LIGAS_B = new Set(["primera-nacional", "primera-b-metropolitana", "brasileirao-serie-b", "championship", "laliga-2", "serie-b", "2-bundesliga", "ligue-2", "liga-portugal-2", "eerste-divisie", "segunda-uruguay", "primera-b-chile", "primera-b-colombia"]);

/** País (en español) de cada liga local. Los torneos de varios países no figuran. */
export const PAIS_DE_LIGA: Record<string, string> = {
  "primera-nacional": "Argentina", "primera-b-metropolitana": "Argentina", "liga-profesional-argentina": "Argentina",
  brasileirao: "Brasil", "brasileirao-serie-b": "Brasil",
  "liga-uruguaya": "Uruguay", "segunda-uruguay": "Uruguay", "liga-chilena": "Chile", "primera-b-chile": "Chile",
  "liga-colombiana": "Colombia", "primera-b-colombia": "Colombia", "liga-paraguaya": "Paraguay", "liga-peruana": "Perú",
  "liga-ecuatoriana": "Ecuador", "liga-boliviana": "Bolivia", "liga-venezolana": "Venezuela",
  "premier-league": "Inglaterra", championship: "Inglaterra", laliga: "España", "laliga-2": "España",
  "serie-a": "Italia", "serie-b": "Italia", bundesliga: "Alemania", "2-bundesliga": "Alemania",
  "ligue-1": "Francia", "ligue-2": "Francia", "liga-portugal-2": "Portugal", "eerste-divisie": "Países Bajos", mls: "Estados Unidos",
};

/** Fuerza de un club: base de la liga más hasta 1 punto según el puesto (0 = primero, 1 = último). */
export function fuerzaClub(slugLiga: string, puestoRelativo: number): number {
  const base = FUERZA_LIGA[slugLiga] ?? 2;
  return Math.round((base + (1 - Math.max(0, Math.min(1, puestoRelativo)))) * 100) / 100;
}

/** Fuerza de club que le corresponde a una valoración. */
export const fuerzaIdeal = (valoracion: number): number => 1 + ((valoracion - 60) / 39) * 4.5;

const limitar = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Poisson sencillo (Knuth). Con medias chicas alcanza. */
export function poisson(media: number, azar: Azar): number {
  const L = Math.exp(-Math.max(0, media));
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= azar();
  } while (p > L && k < 60);
  return k - 1;
}

const normal = (azar: Azar) => (azar() + azar() + azar() - 1.5) * 2; // ~N(0,1) aproximada

/** Cuánto crece (o baja) un jugador por edad, antes de ajustar. Los porteros duran más. */
function cambioBase(edad: number, posicion: Posicion): number {
  if (edad <= 19) return 3.3;
  if (edad <= 23) return 2.7;
  if (edad <= 27) return 1.4;
  if (edad <= 30) return 0.4;
  if (posicion === "portero") return edad <= 34 ? -0.4 : -1.2;
  if (edad <= 33) return -1.0;
  return -2.0;
}

const MULT_GOLES: Record<Posicion, number> = { delantero: 1, mediocampista: 0.45, defensor: 0.15, portero: 0 };
const MULT_ASIST: Record<Posicion, number> = { delantero: 0.5, mediocampista: 1, defensor: 0.3, portero: 0 };

/** Con qué copa continental compite un club (y desde qué puesto de su tabla). */
export function copaDe(club: Pick<ClubBase, "slug" | "zona" | "q">): { copa: TrofeoClave; qmin: number } | null {
  if (LIGAS_B.has(club.slug)) return null;
  const grandes = ["premier-league", "laliga", "serie-a", "bundesliga", "ligue-1"];
  if (club.slug === "champions-league") return { copa: "champions", qmin: 0 };
  if (club.slug === "europa-league") return { copa: "europa", qmin: 0 };
  if (club.slug === "copa-libertadores") return { copa: "libertadores", qmin: 0 };
  if (club.slug === "copa-sudamericana") return { copa: "sudamericana", qmin: 0 };
  if (grandes.includes(club.slug)) return club.q >= 0.6 ? { copa: "champions", qmin: 0.6 } : club.q >= 0.35 ? { copa: "europa", qmin: 0.35 } : null;
  if (club.zona === "SA") {
    const grande = club.slug === "brasileirao" || club.slug === "liga-profesional-argentina";
    const corte = grande ? 0.55 : 0.7;
    const corteSud = grande ? 0.2 : 0.3;
    return club.q >= corte ? { copa: "libertadores", qmin: corte } : club.q >= corteSud ? { copa: "sudamericana", qmin: corteSud } : null;
  }
  return null;
}

const NOMBRE_COPA: Record<string, string> = {
  liga: "Campeón de liga",
  champions: "Champions League",
  europa: "Europa League",
  libertadores: "Copa Libertadores",
  sudamericana: "Copa Sudamericana",
};
const MAX_COPA: Record<string, number> = { champions: 0.3, europa: 0.25, libertadores: 0.28, sudamericana: 0.25 };

export type ResultadoTemporada = {
  /** Las finales que se juegan con tu jugada (clave del trofeo y torneo). */
  finales?: Array<{ clave: TrofeoClave; torneo: string; seleccion: boolean }>;
  /** Para los premios, que se calculan cuando se conocen los títulos. */
  minutos?: number;
  enEuropa?: boolean;
  /** «Mundial», «Copa América»… si la selección llegó a la final. */
  torneoSel?: string | null;
  goles: number;
  asist: number;
  salvadas: number;
  vallas: number;
  despues: number;
  nota: string | null;
  trofeos: TrofeoClave[];
  premios: PremioClave[];
  seleccion: string | null;
  golesSel: number;
};

const ETAPAS_TORNEO = ["Campeón", "Subcampeón", "Semifinales", "Cuartos de final", "Octavos de final", "Fase de grupos"];

/** Cómo le fue a la selección en un torneo, según su probabilidad de ser campeón. */
function resultadoTorneo(p: number, azar: Azar): number {
  const r = azar();
  if (r < p) return 0;
  if (r < p * 2) return 1;
  if (r < p * 3.6) return 2;
  if (r < p * 6) return 3;
  if (r < p * 9) return 4;
  return 5;
}

/** Simula un año en un club (y, si te convocan, el torneo de selecciones de ese año). */
export function simularTemporada(
  edad: number,
  valoracion: number,
  club: ClubBase,
  anios: number,
  perfil: Perfil,
  azar: Azar,
): ResultadoTemporada {
  const pos = perfil.posicion;
  const ideal = fuerzaIdeal(valoracion);
  const brecha = club.fuerza - ideal; // >0: el club es más fuerte que vos

  // Minutos: en un club que te queda grande jugás menos.
  let minutos = 1;
  if (brecha > 1.6) minutos = 0.3;
  else if (brecha > 0.8) minutos = 0.55;
  else if (brecha > 0.4) minutos = 0.85;
  const notas: string[] = [];
  if (minutos <= 0.55) notas.push("Jugó poco: el club le quedó grande");

  const lesion = azar() < 0.08;
  if (lesion) {
    minutos *= 0.5;
    notas.push("Se lesionó");
  }

  let goles = 0;
  let asist = 0;
  let salvadas = 0;
  let vallas = 0;
  let aporteReal = 0;
  let aporteEsp = 0;

  if (pos === "portero") {
    const partidos = 38 * minutos;
    const pVallas = limitar(0.1 + 0.055 * club.fuerza + (valoracion - 60) / 320, 0.08, 0.6);
    vallas = poisson(partidos * pVallas, azar);
    const porPartido = (5.4 - 0.5 * club.fuerza) * (0.8 + (valoracion - 60) / 200);
    salvadas = poisson(Math.max(0, partidos * porPartido), azar);
    aporteReal = vallas;
    aporteEsp = Math.max(1, partidos * pVallas);
  } else {
    const base = Math.max(0, (valoracion - 48) / 51) * 24;
    const factor = minutos * (1 + 0.04 * (club.fuerza - 3));
    const espG = base * MULT_GOLES[pos] * factor;
    const espA = base * 0.8 * MULT_ASIST[pos] * factor;
    goles = poisson(espG, azar);
    asist = poisson(espA, azar);
    aporteReal = goles + 0.6 * asist;
    aporteEsp = espG + 0.6 * espA;
  }

  // Cambio de valoración.
  let cambio = cambioBase(edad, pos);
  if (aporteEsp > 0) cambio += limitar(((aporteReal - aporteEsp) / Math.max(3, aporteEsp)) * 2.2, -1.8, 1.8);
  if (brecha >= -0.2 && brecha <= 0.8) cambio += 0.7; // el club ideal para crecer
  else if (brecha > 0.8) cambio -= 1.2; // banco
  else if (brecha < -0.8) cambio -= 1.0; // te quedaste corto de nivel
  cambio += (anios - 1) * 0.3; // la continuidad ayuda
  if (lesion) cambio -= 1.5;
  cambio += normal(azar) * 0.7;
  // Arriba cuesta cada vez más: la 99 no se regala.
  if (cambio > 0) cambio *= limitar((VALORACION_MAX + 1 - valoracion) / 22, 0.13, 1);
  const despues = limitar(Math.round(valoracion + cambio), 45, VALORACION_MAX);

  // Títulos del club: liga y, si le toca, copa continental. Los grandes ganan más; vos ayudás.
  const trofeos: TrofeoClave[] = [];
  const finales: Array<{ clave: TrofeoClave; torneo: string; seleccion: boolean }> = [];
  const ayuda = limitar((valoracion - 75) / 60, -0.1, 0.4) * (minutos >= 0.6 ? 1 : 0.3);
  if (azar() < limitar(0.45 * Math.pow(club.q, 2.2) * (1 + ayuda), 0, 0.75)) trofeos.push("liga");
  const copa = copaDe(club);
  if (copa) {
    const rel = limitar((club.q - copa.qmin) / Math.max(0.01, 1 - copa.qmin), 0, 1);
    const pc = MAX_COPA[copa.copa] * Math.pow(0.25 + 0.75 * rel, 2) * (1 + ayuda);
    // Se llega a la final con el doble de chances de lo que antes era ganarla;
    // la final la definís vos.
    if (azar() < Math.min(0.85, pc * 2)) finales.push({ clave: copa.copa, torneo: NOMBRE_COPA[copa.copa], seleccion: false });
  }

  // Selección.
  const anio = anioDe(edad);
  const pais = paisDe(perfil.pais);
  let seleccion: string | null = null;
  let golesSel = 0;
  let torneoSel: string | null = null;
  if (valoracion >= VALORACION_SELECCION) {
    const boost = 1 + limitar((valoracion - 83) / 60, 0, 0.3);
    let torneo: { nombre: string; clave: TrofeoClave; p: number } | null = null;
    if (anio % 4 === 2) {
      torneo = { nombre: "Mundial", clave: "mundial", p: (0.16 * Math.pow(Math.max(0, pais.fuerza - 2) / 3, 2.2) + 0.003) * boost };
    } else if (anio % 4 === 0 && pais.conf === "CONMEBOL") {
      torneo = { nombre: "Copa América", clave: "continental", p: 0.32 * Math.pow((pais.fuerza - 1.5) / 3.5, 2) * boost };
    } else if (anio % 4 === 0 && pais.conf === "UEFA") {
      torneo = { nombre: "Eurocopa", clave: "continental", p: 0.24 * Math.pow(Math.max(0, pais.fuerza - 2) / 3, 1.8) * boost };
    }
    if (torneo) {
      const r = resultadoTorneo(torneo.p, azar);
      seleccion = `${torneo.nombre}: ${ETAPAS_TORNEO[r]}`;
      // Campeón o subcampeón: llegó a la final, y la final la definís vos.
      if (r <= 1) {
        finales.push({ clave: torneo.clave, torneo: torneo.nombre, seleccion: true });
        torneoSel = torneo.nombre;
      }
      if (pos !== "portero") golesSel = poisson(Math.max(0.2, (valoracion - 55) / 40) * MULT_GOLES[pos] * (r === 5 ? 0.9 : 2.4 - r * 0.2), azar);
    } else seleccion = "Convocado (sin torneo este año)";
  }

  const nota = notas.length ? notas.join(" · ") : null;
  const parcial: ResultadoTemporada = { goles, asist, salvadas, vallas, despues, nota, trofeos, premios: [], seleccion, golesSel, finales, minutos, enEuropa: club.zona === "EU", torneoSel };
  return parcial;
}

/** Premios individuales del año, cuando ya se sabe qué títulos se ganaron. */
export function premiosDe(r: ResultadoTemporada, pos: Posicion, azar: Azar): PremioClave[] {
  const { goles, vallas, despues, trofeos } = r;
  const minutos = r.minutos ?? 1;
  const enEuropa = r.enEuropa ?? false;
  const titSel = trofeos.find((t) => t === "mundial" || t === "continental") ?? null;
  const premios: PremioClave[] = [];
  if (pos === "portero") {
    if (minutos >= 0.8 && vallas > Math.round(19.5 + normal(azar) * 2.5)) premios.push("guante");
  } else if (enEuropa && goles > Math.round(28 + normal(azar) * 3.5)) premios.push("bota");
  // 50 goles + asistencias en el año con más de 90 de valoración: Balón de Oro seguro.
  if (pos !== "portero" && r.goles + r.asist >= 50 && despues > 90) {
    premios.push("balon");
  } else if (despues >= 88) {
    const puntos =
      despues +
      (trofeos.includes("champions") ? 3 : 0) +
      (trofeos.some((t) => t === "libertadores" || t === "europa" || t === "sudamericana") ? 2 : 0) +
      (titSel ? 2 : 0) +
      (premios.includes("bota") ? 1.5 : 0) +
      (trofeos.includes("liga") ? 1 : 0) +
      (premios.includes("guante") ? 1 : 0) -
      (pos === "portero" ? 3 : 0) -
      (enEuropa ? 0 : 1.5) -
      (minutos < 0.8 ? 3 : 0) +
      normal(azar) * 1.2;
    if (puntos > 96.5 + normal(azar) * 1.5) premios.push("balon");
  }

  return premios;
}


/**
 * Arma las ofertas. A los 16 son dos clubes flojos de la B; después, tres
 * (cuatro desde los 18) alrededor de lo que te corresponde: uno por debajo,
 * uno justo y uno o dos más grandes. Además, al terminar un contrato podés
 * quedarte en tu club si rendiste (ver `renovacionDe`). Cada una trae su contrato de 1 a 3 años.
 */
export function armarOfertas(valoracion: number, edad: number, pool: ClubBase[], azar: Azar, evitarId: number | null = null, pais: string | null = null): Oferta[] {
  const disponibles = pool.filter((c) => c.id !== evitarId);
  const aniosAzar = (): 1 | 2 | 3 => (Math.floor(azar() * 3) + 1) as 1 | 2 | 3;
  const barajar = <T>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  if (edad <= EDAD_INICIAL) {
    const masFlojos = (xs: ClubBase[]) => [...xs].sort((a, b) => a.fuerza - b.fuerza).slice(0, 12);
    const propios = pais ? disponibles.filter((c) => c.pais === pais) : [];
    const propiosB = propios.filter((c) => LIGAS_B.has(c.slug));
    // 1) clubes de la B del país; 2) los más flojos del país; 3) los más flojos de todos.
    const flojos = propiosB.length >= 3 ? masFlojos(propiosB) : propios.length >= 3 ? masFlojos(propios) : masFlojos(disponibles);
    const elegidos = barajar(flojos).slice(0, 2);
    // Los primeros contratos tienen años distintos para que se pueda elegir.
    return elegidos.map((c, i) => ({ ...c, anios: ((i % 3) + 1) as 1 | 2 | 3 }));
  }

  const cantidad = edad >= EDAD_MAS_CLUBES ? 4 : 3;
  const ideal = fuerzaIdeal(valoracion);
  const objetivos = [ideal - 0.6, ideal + 0.2, ideal + 0.7, ideal + 1.3].slice(0, cantidad);
  const usados = new Set<number>();
  const ofertas: Oferta[] = [];
  for (const objetivo of objetivos) {
    const cerca = disponibles
      .filter((c) => !usados.has(c.id))
      .sort((a, b) => Math.abs(a.fuerza - objetivo) - Math.abs(b.fuerza - objetivo))
      .slice(0, 4);
    if (cerca.length === 0) continue;
    const c = cerca[Math.floor(azar() * cerca.length)];
    usados.add(c.id);
    ofertas.push({ ...c, anios: aniosAzar() });
  }
  // Orden de menor a mayor fuerza: se lee mejor.
  return ofertas.sort((a, b) => a.fuerza - b.fuerza);
}

const trofeosVacios = (): Record<TrofeoClave, number> => ({ liga: 0, champions: 0, europa: 0, libertadores: 0, sudamericana: 0, mundial: 0, continental: 0 });

export function carreraNueva(perfil: Perfil, pool: ClubBase[], azar: Azar): Carrera {
  const ofertas = armarOfertas(VALORACION_INICIAL, EDAD_INICIAL, pool, azar, null, perfil.pais);
  const propias = ofertas.filter((o) => o.pais === perfil.pais).length;
  return {
    perfil,
    edad: EDAD_INICIAL,
    valoracion: VALORACION_INICIAL,
    goles: 0,
    asist: 0,
    salvadas: 0,
    vallas: 0,
    golesSel: 0,
    maxima: VALORACION_INICIAL,
    clubes: 0,
    trofeos: trofeosVacios(),
    premios: { balon: 0, bota: 0, guante: 0 },
    historia: [],
    ofertas,
    aviso: propias < 3 ? `Todavía no tenemos la segunda división de ${perfil.pais}: tus primeras ofertas son de clubes de otros países.` : null,
    terminada: false,
  };
}

const nombreTrofeo = (t: TrofeoClave, conf: Confederacion): string =>
  t === "mundial" ? "Copa del Mundo" : t === "continental" ? (conf === "CONMEBOL" ? "Copa América" : "Eurocopa") : (NOMBRE_COPA[t] ?? t);
const nombrePremio: Record<PremioClave, string> = { balon: "Balón de Oro", bota: "Bota de Oro", guante: "Guante de Oro" };

/** Firma una oferta: se juegan los años del contrato (sin pasar del retiro) y salen las nuevas ofertas. */
export function firmar(c: Carrera, oferta: Oferta, pool: ClubBase[], azar: Azar): Carrera {
  if (c.terminada || !c.ofertas || c.pendiente) return c;
  const sig: Carrera = {
    ...c,
    historia: [...c.historia],
    ofertas: null,
    renovacion: null,
    clubes: c.clubes + 1,
    trofeos: { ...c.trofeos },
    premios: { ...c.premios },
    ultimaFinal: null,
  };
  return jugarContrato(sig, oferta, 0, pool, azar);
}

/**
 * Juega los años del contrato desde `desde`. Si un año tiene una final, la
 * carrera queda en pausa (`pendiente`) hasta que juegues la jugada.
 */
function jugarContrato(sig: Carrera, oferta: Oferta, desde: number, pool: ClubBase[], azar: Azar): Carrera {
  for (let i = desde; i < oferta.anios && sig.edad < EDAD_RETIRO; i++) {
    const r = simularTemporada(sig.edad, sig.valoracion, oferta, oferta.anios, sig.perfil, azar);
    if (r.finales && r.finales.length > 0) {
      const primera = r.finales[0];
      sig.pendiente = { oferta, anio: i, parcial: r, finales: [armarFinal(sig, oferta, primera, pool, azar)], actual: 0 };
      return sig;
    }
    cerrarTemporada(sig, oferta, r, azar);
  }
  return terminarContrato(sig, oferta, pool, azar);
}

function terminarContrato(sig: Carrera, oferta: Oferta, pool: ClubBase[], azar: Azar): Carrera {
  sig.pendiente = null;
  if (sig.edad >= EDAD_RETIRO) {
    sig.terminada = true;
    sig.clubActual = null;
    sig.renovacion = null;
  } else {
    sig.ofertas = armarOfertas(sig.valoracion, sig.edad, pool, azar, oferta.id);
    const { anios: _a, ...club } = oferta;
    void _a;
    sig.clubActual = club;
    sig.renovacion = renovacionDe(sig, azar);
  }
  return sig;
}

/** Te quedás en tu club: un contrato nuevo con los años que te ofrecieron. */
export function quedarse(c: Carrera, pool: ClubBase[], azar: Azar): Carrera {
  if (c.terminada || !c.ofertas || c.pendiente || !c.clubActual || !c.renovacion?.puede) return c;
  const sig: Carrera = {
    ...c,
    historia: [...c.historia],
    ofertas: null,
    trofeos: { ...c.trofeos },
    premios: { ...c.premios },
    ultimaFinal: null,
    renovacion: null,
  };
  // La fuerza del club puede haber cambiado: se toma la de ahora si sigue en el pool.
  const hoy = pool.find((x) => x.id === c.clubActual!.id) ?? c.clubActual;
  return jugarContrato(sig, { ...hoy, anios: c.renovacion.anios }, 0, pool, azar);
}

/** El rival de una final: un club fuerte de la misma zona, o una selección fuerte. */
function armarFinal(c: Carrera, club: ClubBase, f: { clave: TrofeoClave; torneo: string; seleccion: boolean }, pool: ClubBase[], azar: Azar): Final {
  const portero = c.perfil.posicion === "portero";
  if (f.seleccion) {
    const mio = paisDe(c.perfil.pais);
    const conf = f.clave === "continental" ? mio.conf : null;
    const cand = PAISES.filter((p) => p.nombre !== mio.nombre && p.fuerza >= 3.5 && (!conf || p.conf === conf));
    const rival = cand.length ? cand[Math.floor(azar() * cand.length)] : PAISES.find((p) => p.nombre !== mio.nombre)!;
    return finalNueva(f.torneo, f.clave, rival.nombre, portero, (mio.fuerza - rival.fuerza) / 2, azar);
  }
  const cand = pool
    .filter((x) => x.id !== club.id && x.zona === club.zona && !LIGAS_B.has(x.slug))
    .sort((a, b) => b.fuerza - a.fuerza)
    .slice(0, 16);
  const rival = cand.length ? cand[Math.floor(azar() * cand.length)] : null;
  return finalNueva(f.torneo, f.clave, rival?.nombre ?? "el rival", portero, rival ? (club.fuerza - rival.fuerza) / 1.5 : 0, azar);
}

/** Opciones válidas de la jugada en curso (vacío si no hay ninguna). */
export function opcionesPendientes(c: Carrera): string[] {
  const f = c.pendiente?.finales[c.pendiente.actual];
  return f ? opcionesDe(f) : [];
}

/**
 * Tu jugada en la final en curso. Cuando la final termina, se suma (o no) el
 * título; si había otra final ese año, se arma; si no, se cierra la temporada
 * y sigue el contrato.
 */
export function jugarMomento(c: Carrera, eleccion: string, pool: ClubBase[], azar: Azar): Carrera {
  const p = c.pendiente;
  if (!p || c.terminada) return c;
  const f = p.finales[p.actual];
  if (!f || !opcionesDe(f).includes(eleccion)) return c;

  const nivel = (c.valoracion - VALORACION_INICIAL) / (VALORACION_MAX - VALORACION_INICIAL);
  const jugada = jugarFinal(f, eleccion, nivel, azar);
  const finales = [...p.finales];
  finales[p.actual] = jugada;
  const sig: Carrera = { ...c, historia: [...c.historia], trofeos: { ...c.trofeos }, premios: { ...c.premios }, pendiente: { ...p, finales }, ultimaFinal: null };
  if (!jugada.terminada) return sig;

  // Terminó esta final.
  sig.ultimaFinal = jugada;
  const parcial: ResultadoTemporada = { ...p.parcial, trofeos: [...p.parcial.trofeos] };
  const def = p.parcial.finales?.[p.actual];
  if (jugada.gano && def) parcial.trofeos.push(def.clave);
  if (def?.seleccion && p.parcial.torneoSel) parcial.seleccion = `${p.parcial.torneoSel}: ${jugada.gano ? "Campeón" : "Subcampeón"}`;
  sig.pendiente = { ...p, finales, parcial };

  // ¿Queda otra final este año?
  const siguiente = p.parcial.finales?.[p.actual + 1];
  if (siguiente) {
    sig.pendiente = { ...sig.pendiente, finales: [...finales, armarFinal(sig, p.oferta, siguiente, pool, azar)], actual: p.actual + 1 };
    return sig;
  }

  cerrarTemporada(sig, p.oferta, parcial, azar);
  sig.pendiente = null;
  return jugarContrato(sig, p.oferta, p.anio + 1, pool, azar);
}

/** Suma el año a la historia y a los totales. */
function cerrarTemporada(sig: Carrera, oferta: Oferta, r: ResultadoTemporada, azar: Azar) {
  const conf = paisDe(sig.perfil.pais).conf;
  const premios = premiosDe(r, sig.perfil.posicion, azar);
  sig.historia.push({
    edad: sig.edad,
    anio: anioDe(sig.edad),
    club: oferta.nombre,
    escudo: oferta.escudo,
    liga: oferta.liga,
    goles: r.goles,
    asist: r.asist,
    salvadas: r.salvadas,
    vallas: r.vallas,
    antes: sig.valoracion,
    despues: r.despues,
    nota: r.nota,
    trofeos: r.trofeos.map((t) => nombreTrofeo(t, conf)),
    premios: premios.map((p) => nombrePremio[p]),
    seleccion: r.seleccion,
    golesSel: r.golesSel,
  });
  sig.goles += r.goles;
  sig.asist += r.asist;
  sig.salvadas += r.salvadas;
  sig.vallas += r.vallas;
  sig.golesSel += r.golesSel;
  for (const t of r.trofeos) sig.trofeos[t] += 1;
  for (const p of premios) sig.premios[p] += 1;
  sig.valoracion = r.despues;
  sig.maxima = Math.max(sig.maxima, r.despues);
  sig.edad += 1;
}

export const totalTrofeos = (c: Pick<Carrera, "trofeos">): number => Object.values(c.trofeos).reduce((a, b) => a + b, 0);

/**
 * Puntos del ranking: lo que aportaste (goles y asistencias, o vallas
 * invictas y salvadas si sos portero) + 5 por cada punto de valoración máxima
 * sobre 60 + 10 por trofeo (20 los de selección) + premios individuales.
 */
export function puntosCarrera(c: Pick<Carrera, "goles" | "asist" | "salvadas" | "vallas" | "golesSel" | "maxima" | "trofeos" | "premios" | "perfil">): number {
  const aporte = c.perfil.posicion === "portero" ? c.vallas * 2 + c.salvadas / 10 : c.goles + c.asist / 2 + c.golesSel;
  const trofeosClub = totalTrofeos(c) - c.trofeos.mundial - c.trofeos.continental;
  return Math.round(aporte + 5 * (c.maxima - VALORACION_INICIAL) + 10 * trofeosClub + 20 * (c.trofeos.mundial + c.trofeos.continental) + 40 * c.premios.balon + 10 * (c.premios.bota + c.premios.guante));
}

/** Un apodo según cómo terminó, para el resumen. */
export function titulo(c: Pick<Carrera, "maxima" | "premios">): string {
  if (c.premios.balon >= 3) return "El mejor de la historia";
  if (c.premios.balon >= 1) return "Balón de Oro";
  if (c.maxima >= 95) return "Leyenda del fútbol";
  if (c.maxima >= 90) return "Crack mundial";
  if (c.maxima >= 85) return "Estrella";
  if (c.maxima >= 78) return "Titular de primer nivel";
  if (c.maxima >= 70) return "Jugador de carrera larga";
  return "Un recorrido de barrio";
}
