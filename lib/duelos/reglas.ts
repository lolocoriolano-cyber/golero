/**
 * Reglas del desafío «Escudos» entre dos amigos. Son funciones puras, sin base
 * de datos, para poder probarlas solas. El tiempo de cada ronda lo manda el
 * servidor: el reloj del navegador es solo para mostrar.
 */

export const RONDAS = 10;
/** Tiempo para contestar cada escudo. */
export const RONDA_MS = 15_000;
/** Tiempo para contestar una pregunta de opciones (hay que leer el contexto). */
export const RONDA_OPCIONES_MS = 20_000;

/** Tipos de desafío entre amigos. «mixto» sortea cada pregunta entre los de opciones. */
export type TipoDesafio = {
  id: "escudos" | "ganador" | "tabla" | "campana" | "mixto";
  nombre: string;
  resumen: string;
  /** Cómo se contesta: escribiendo el nombre o tocando una opción. */
  modo: "texto" | "opciones";
  /** «escudo» o «pregunta», para los textos de la pantalla. */
  unidad: "escudo" | "pregunta";
};

export const TIPOS_DESAFIO: TipoDesafio[] = [
  { id: "escudos", nombre: "Escudos", resumen: "Te mostramos un escudo y escribís de qué equipo es.", modo: "texto", unidad: "escudo" },
  { id: "ganador", nombre: "¿Quién ganó?", resumen: "Un partido de verdad: ganó uno, ganó el otro o empataron.", modo: "opciones", unidad: "pregunta" },
  { id: "tabla", nombre: "¿Quién tiene más puntos?", resumen: "Dos equipos de la misma tabla: elegí el que tiene más puntos.", modo: "opciones", unidad: "pregunta" },
  { id: "campana", nombre: "¿De quién es esta campaña?", resumen: "Partidos, goles y puntos: adiviná a qué equipo pertenecen.", modo: "opciones", unidad: "pregunta" },
  { id: "mixto", nombre: "Mixto", resumen: "Mezcla de preguntas de partidos y de tablas de posiciones.", modo: "opciones", unidad: "pregunta" },
];

export function tipoDesafio(id: string): TipoDesafio {
  return TIPOS_DESAFIO.find((t) => t.id === id) ?? TIPOS_DESAFIO[0];
}

export const rondaMs = (tipo: string): number => (tipoDesafio(tipo).modo === "texto" ? RONDA_MS : RONDA_OPCIONES_MS);
/** Cuánto se muestra la respuesta antes de pasar al escudo siguiente. */
export const REVELA_MS = 4_000;
/** Cuenta regresiva desde que el rival acepta hasta el primer escudo. */
export const CUENTA_MS = 4_000;
/** Margen para que no pierda quien tiene internet lenta. */
export const MARGEN_MS = 1_000;
/** La invitación vale este tiempo; quien desafía tiene que seguir en la pantalla. */
export const INVITACION_MS = 10 * 60 * 1000;
export const PRESENCIA_MS = 30_000;

export const PUNTOS_ACIERTO = 100;
export const PUNTOS_RAPIDEZ_MAX = 50;

/** 100 por acertar, más hasta 50 según cuánto tiempo sobraba. Errar o no contestar: 0. */
export function puntosPorAcierto(restanteMs: number, totalMs: number = RONDA_MS): number {
  const fraccion = Math.max(0, Math.min(1, restanteMs / totalMs));
  return PUNTOS_ACIERTO + Math.round(PUNTOS_RAPIDEZ_MAX * fraccion);
}

/** Palabras que casi nunca decide cuál es el club: "CA Independiente" y "Independiente" son lo mismo. */
const SOBRAN = new Set(["fc", "cf", "sc", "ac", "as", "cd", "ca", "club", "de", "del", "la", "el", "fk", "sk", "afc", "ud", "sd", "ssc", "rc", "cfc", "futbol", "clube", "football", "calcio", "the"]);

export function normalizarTexto(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " y ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** El nombre sin las palabras de relleno ni los números sueltos (el «04» de Bayer 04). */
export function claveEquipo(nombre: string): string {
  const palabras = normalizarTexto(nombre)
    .split(" ")
    .filter((p) => p && !SOBRAN.has(p) && !/^\d+$/.test(p));
  return palabras.length ? palabras.join(" ") : normalizarTexto(nombre);
}

function distancia(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  let previa = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    for (let j = 1; j <= b.length; j++) {
      actual[j] = Math.min(previa[j] + 1, actual[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previa = actual;
  }
  return previa[b.length];
}

/** Primeras palabras que comparten muchos clubes: con solo eso no alcanza para acertar. */
const AMBIGUAS = new Set(["real", "atletico", "sporting", "deportivo", "athletic", "olympique", "borussia", "inter", "union", "nacional", "independiente", "san", "santa", "sao", "city", "united", "juventud", "rapid", "dynamo", "dinamo", "spartak", "central", "sport", "estudiantes", "argentinos", "defensa", "racing", "rosario", "nueva", "universidad", "club", "ciudad", "deportes", "atletico"]);

/**
 * ¿Lo escrito es el equipo? No importan tildes, mayúsculas, espacios de más ni
 * palabras como «FC» o «Club». Se perdona una letra mal en nombres de 5 a 8
 * letras y dos en los más largos; en los cortos tiene que ser exacto.
 */
export function coincide(escrito: string, equipo: string): boolean {
  const a = claveEquipo(escrito);
  const b = claveEquipo(equipo);
  if (!a || !b) return false;
  if (a === b) return true;
  const sa = a.replace(/ /g, "");
  const sb = b.replace(/ /g, "");
  if (sa === sb) return true;
  // «River» alcanza para «River Plate», salvo que sea una palabra que comparten muchos clubes.
  const primera = b.split(" ")[0];
  if (b.includes(" ") && a === primera && primera.length >= 4 && !AMBIGUAS.has(primera)) return true;
  const tolerancia = sb.length >= 9 ? 2 : sb.length >= 5 ? 1 : 0;
  return distancia(sa, sb) <= tolerancia;
}

/** Excluye lo que no sirve como pregunta: equipos femeninos, reservas y juveniles. */
export function nombreSirve(nombre: string): boolean {
  return !/\b(w|women|femenino|fem|ii|iii|b|reserves?|u-?\d{2}|sub-?\d{2}|youth)\b/i.test(nombre);
}

export const USUARIO_MIN = 3;
export const USUARIO_MAX = 20;
export const USUARIO_RE = /^[a-z0-9_]+$/;

/** Devuelve el usuario ya limpio o un mensaje de error. */
export function revisarUsuario(crudo: string): { ok: true; usuario: string } | { ok: false; error: string } {
  const u = crudo.trim().toLowerCase().replace(/^@/, "");
  if (u.length < USUARIO_MIN || u.length > USUARIO_MAX) return { ok: false, error: `El usuario tiene entre ${USUARIO_MIN} y ${USUARIO_MAX} caracteres.` };
  if (!USUARIO_RE.test(u)) return { ok: false, error: "Solo letras sin tildes, números y guion bajo (_)." };
  return { ok: true, usuario: u };
}
