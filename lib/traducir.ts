/**
 * La API manda en inglés los nombres de países, las rondas y los estados de
 * los partidos. Esto los pasa a castellano para mostrarlos. Lo que no está
 * en las listas se muestra como viene: mejor en inglés que inventado.
 */

const PAISES: Record<string, string> = {
  world: "Internacional",
  argentina: "Argentina",
  brazil: "Brasil",
  uruguay: "Uruguay",
  paraguay: "Paraguay",
  chile: "Chile",
  bolivia: "Bolivia",
  peru: "Perú",
  ecuador: "Ecuador",
  colombia: "Colombia",
  venezuela: "Venezuela",
  mexico: "México",
  usa: "Estados Unidos",
  "united states": "Estados Unidos",
  canada: "Canadá",
  spain: "España",
  england: "Inglaterra",
  scotland: "Escocia",
  wales: "Gales",
  "northern ireland": "Irlanda del Norte",
  ireland: "Irlanda",
  germany: "Alemania",
  france: "Francia",
  italy: "Italia",
  portugal: "Portugal",
  netherlands: "Países Bajos",
  belgium: "Bélgica",
  switzerland: "Suiza",
  austria: "Austria",
  denmark: "Dinamarca",
  sweden: "Suecia",
  norway: "Noruega",
  finland: "Finlandia",
  poland: "Polonia",
  "czech republic": "República Checa",
  czechia: "República Checa",
  slovakia: "Eslovaquia",
  croatia: "Croacia",
  serbia: "Serbia",
  slovenia: "Eslovenia",
  hungary: "Hungría",
  romania: "Rumania",
  bulgaria: "Bulgaria",
  greece: "Grecia",
  turkey: "Turquía",
  türkiye: "Turquía",
  ukraine: "Ucrania",
  russia: "Rusia",
  cyprus: "Chipre",
  israel: "Israel",
  azerbaijan: "Azerbaiyán",
  kazakhstan: "Kazajistán",
  "saudi arabia": "Arabia Saudita",
  qatar: "Catar",
  japan: "Japón",
  "south korea": "Corea del Sur",
  "korea republic": "Corea del Sur",
  australia: "Australia",
  morocco: "Marruecos",
  egypt: "Egipto",
  "south africa": "Sudáfrica",
  nigeria: "Nigeria",
  senegal: "Senegal",
  ghana: "Ghana",
  cameroon: "Camerún",
  "ivory coast": "Costa de Marfil",
  algeria: "Argelia",
  tunisia: "Túnez",
  "costa rica": "Costa Rica",
  panama: "Panamá",
  honduras: "Honduras",
  jamaica: "Jamaica",
};

/** Minúsculas y sin tildes, para comparar lo que escribe la persona. */
export function normalizar(t: string): string {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/**
 * Nombres (como los manda la API, en inglés) de los países que coinciden con lo
 * escrito, en castellano o en inglés: "brasil" y "brazil" dan los dos "brazil".
 * Pide 3 letras o más para no traer medio mundo con una sola letra.
 */
export function paisesQueCoinciden(texto: string): string[] {
  const q = normalizar(texto);
  if (q.length < 3) return [];
  return Object.entries(PAISES)
    .filter(([ingles, castellano]) => normalizar(ingles).includes(q) || normalizar(castellano).includes(q))
    .map(([ingles]) => ingles);
}

export function pais(nombre: string | null | undefined): string | null {
  if (!nombre) return null;
  return PAISES[nombre.trim().toLowerCase()] ?? nombre;
}

const FASES: Array<[RegExp, string]> = [
  [/^regular season$/i, ""],
  [/^group stage$/i, "Fase de grupos"],
  [/^league stage$/i, "Fase liga"],
  [/^league phase$/i, "Fase liga"],
  [/^(1st|first) round$/i, "Primera ronda"],
  [/^(2nd|second) round$/i, "Segunda ronda"],
  [/^(3rd|third) round$/i, "Tercera ronda"],
  [/^qualifying$/i, "Clasificación"],
  [/^preliminary round$/i, "Ronda preliminar"],
];

const RONDAS: Array<[RegExp, string]> = [
  [/^3rd place|third place/i, "Tercer puesto"],
  [/semi-?finals?/i, "Semifinal"],
  [/quarter-?finals?|4th finals?/i, "Cuartos de final"],
  [/round of 16|8th finals?|1\/8/i, "Octavos de final"],
  [/round of 32|16th finals?|1\/16/i, "Dieciseisavos de final"],
  [/^finals?$/i, "Final"],
  [/play-?\s?offs?$/i, "Playoffs"],
];

/**
 * «Regular Season - 15» → «Fecha 15»; «Clausura - Quarter-finals» →
 * «Clausura · Cuartos de final»; «Group Stage - 2» → «Fase de grupos · Fecha 2».
 */
export function ronda(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const partes = texto.split(" - ").map((p) => p.trim());
  const salida: string[] = [];
  for (const p of partes) {
    if (/^\d+$/.test(p)) {
      salida.push(`Fecha ${p}`);
      continue;
    }
    const fase = FASES.find(([re]) => re.test(p));
    if (fase) {
      if (fase[1]) salida.push(fase[1]);
      continue;
    }
    const r = RONDAS.find(([re]) => re.test(p));
    if (r) {
      salida.push(r[1]);
      continue;
    }
    salida.push(p.replace(/\bGroup\b/g, "Grupo"));
  }
  return salida.join(" · ") || texto;
}

const ESTADOS: Array<[RegExp, string]> = [
  [/not started|scheduled|time to be defined|to be announced|tba/i, "Por jugar"],
  [/after penalt/i, "Final (por penales)"],
  [/after extra/i, "Final (con alargue)"],
  [/^finished|full time|^ft$/i, "Final"],
  [/half.?time|^ht$/i, "Entretiempo"],
  [/first half|1st half/i, "Primer tiempo"],
  [/second half|2nd half/i, "Segundo tiempo"],
  [/break/i, "Pausa"],
  [/extra time/i, "Alargue"],
  [/penalt/i, "Penales"],
  [/postponed/i, "Postergado"],
  [/cancel/i, "Cancelado"],
  [/suspend/i, "Suspendido"],
  [/interrupt/i, "Interrumpido"],
  [/abandon/i, "Abandonado"],
  [/awarded|technical loss|walkover/i, "Resuelto en mesa"],
  [/in progress|live/i, "En juego"],
];

export function estado(texto: string | null | undefined): string | null {
  if (!texto) return null;
  return ESTADOS.find(([re]) => re.test(texto))?.[1] ?? texto;
}

/** El puesto de un jugador, en singular y en castellano. Lo que no se conoce se muestra como viene. */
export function puesto(p: string | null | undefined): string | null {
  if (!p) return null;
  const t = p.trim().toLowerCase();
  if (t.startsWith("goalkeeper")) return "Arquero";
  if (t.startsWith("defender")) return "Defensor";
  if (t.startsWith("midfielder")) return "Mediocampista";
  if (t.startsWith("forward") || t.startsWith("attacker")) return "Delantero";
  // Puestos detallados de la ficha del jugador («Centre-Back», «Left Winger»…).
  const detallados: Array<[RegExp, string]> = [
    [/centre-?back|center-?back/, "Defensor central"],
    [/left-?back/, "Lateral izquierdo"],
    [/right-?back/, "Lateral derecho"],
    [/defensive midfield/, "Mediocampista defensivo"],
    [/attacking midfield/, "Mediocampista ofensivo"],
    [/central midfield/, "Mediocampista central"],
    [/left midfield/, "Volante izquierdo"],
    [/right midfield/, "Volante derecho"],
    [/left winger/, "Extremo izquierdo"],
    [/right winger/, "Extremo derecho"],
    [/centre-?forward|center-?forward/, "Centrodelantero"],
    [/second striker/, "Segundo delantero"],
    [/striker/, "Delantero"],
    [/sweeper/, "Líbero"],
  ];
  for (const [re, es] of detallados) if (re.test(t)) return es;
  return p;
}
