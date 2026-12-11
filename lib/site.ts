export const sections = [
  { href: "/", label: "Inicio" },
  { href: "/en-vivo", label: "En vivo" },
  { href: "/resultados", label: "Resultados" },
  { href: "/ligas", label: "Ligas y competiciones" },
  { href: "/equipos", label: "Equipos" },
  { href: "/jugadores", label: "Jugadores" },
  { href: "/noticias", label: "Noticias" },
  { href: "/estadisticas", label: "Estadísticas" },
  { href: "/calendario", label: "Calendario" },
  { href: "/minijuegos", label: "Minijuegos" },
];

export type SeedCompetition = {
  slug: string;
  name: string;
  area: string;
  /** Nombre con el que se la busca en la API, cuando difiere del que mostramos. */
  apiQuery?: string;
  /**
   * País de la competición, con el nombre que usa la API (en inglés: "Brazil",
   * "England"). Sirve para no confundir una «Primera División» con otra.
   */
  pais?: string;
  /**
   * Otros nombres con los que puede figurar en la API (sin tildes da igual).
   * Se prueban junto con `apiQuery` al elegir entre las ligas del país.
   */
  alias?: string[];
  /**
   * Slug de la liga dentro de la cual se muestra: las copas nacionales y los
   * torneos partidos (Clausura) no van en el menú de ligas, sino como opción
   * dentro de la página de su liga.
   */
  padre?: string;
  /** Nombre corto para el selector dentro de la liga («Apertura», «Copa»). */
  etiqueta?: string;
  /**
   * Id en la API. Se completa a mano después de revisar los candidatos que
   * deja `scripts/sync.ts --task=discover`; una vez puesto, no gasta consultas.
   */
  apiId?: number;
  /**
   * Logo propio, servido desde /public, para las competiciones cuyo logo la
   * API no tiene (la dirección que da está rota). Gana sobre el de la API.
   */
  logo?: string;
  /**
   * De dónde salen los datos. Sin poner, Highlightly. «espn»: los datos
   * públicos de ESPN (ver lib/espn.ts), para ligas que Highlightly no tiene;
   * `espnLiga` es el código de la liga allá («arg.3»).
   */
  fuente?: "espn";
  espnLiga?: string;
  /**
   * Torneos que no se juegan todos los años (Eurocopa, Copa América): cada
   * cuántos años hay edición y el año de una edición conocida. Sin esto se
   * pediría la temporada del año en curso y la anterior, y entre ediciones
   * las dos vienen vacías.
   */
  edicionCada?: number;
  edicionBase?: number;
};

/** Las competiciones que seguimos, en orden de prioridad. */
export const competitions: SeedCompetition[] = [
  { slug: "liga-profesional-argentina", name: "Liga Profesional Argentina", area: "Argentina", apiQuery: "Liga Profesional", apiId: 109712, etiqueta: "Liga Profesional" },
  { slug: "copa-libertadores", name: "Copa Libertadores", area: "Sudamérica", apiQuery: "CONMEBOL Libertadores", apiId: 11847 },
  { slug: "copa-sudamericana", name: "Copa Sudamericana", area: "Sudamérica", apiQuery: "CONMEBOL Sudamericana", apiId: 10145 },
  { slug: "champions-league", name: "UEFA Champions League", area: "Europa", apiQuery: "UEFA Champions League", apiId: 2486 },
  { slug: "europa-league", name: "UEFA Europa League", area: "Europa", apiQuery: "UEFA Europa League", apiId: 3337 },
  { slug: "premier-league", name: "Premier League", area: "Inglaterra", apiQuery: "Premier League", apiId: 33973, etiqueta: "Premier League" },
  { slug: "laliga", name: "LaLiga", area: "España", apiQuery: "La Liga", apiId: 119924, etiqueta: "LaLiga" },
  { slug: "serie-a", name: "Serie A", area: "Italia", apiQuery: "Serie A", apiId: 115669, etiqueta: "Serie A" },
  { slug: "bundesliga", name: "Bundesliga", area: "Alemania", apiQuery: "Bundesliga", apiId: 67162, etiqueta: "Bundesliga" },
  { slug: "ligue-1", name: "Ligue 1", area: "Francia", apiQuery: "Ligue 1", apiId: 52695, etiqueta: "Ligue 1" },
  { slug: "primeira-liga", name: "Primeira Liga", area: "Portugal", apiQuery: "Primeira Liga", pais: "Portugal", apiId: 80778, etiqueta: "Primeira Liga" },
  { slug: "eredivisie", name: "Eredivisie", area: "Países Bajos", apiQuery: "Eredivisie", pais: "Netherlands", etiqueta: "Eredivisie" },
  { slug: "brasileirao", name: "Brasileirão", area: "Brasil", apiQuery: "Serie A", apiId: 61205, etiqueta: "Serie A" },
  { slug: "mls", name: "MLS", area: "Estados Unidos y Canadá", apiQuery: "Major League Soccer", apiId: 216087 },
  // México: Liga MX y lo que cuelga de ella (ascenso y copas), más las copas de Concacaf.
  { slug: "liga-mx", name: "Liga MX", area: "México", apiQuery: "Liga MX", pais: "Mexico", alias: ["Liga MX - Apertura", "Liga MX - Clausura", "Primera Division", "Liga BBVA MX"], etiqueta: "Liga MX" },
  { slug: "liga-expansion-mx", name: "Liga de Expansión MX", area: "México", apiQuery: "Liga de Expansion MX", pais: "Mexico", alias: ["Liga de Expansión", "Ascenso MX", "Liga Expansion"], padre: "liga-mx", etiqueta: "Expansión MX" },
  { slug: "copa-mx", name: "Copa MX", area: "México", apiQuery: "Copa MX", pais: "Mexico", alias: ["Copa Mexico"], padre: "liga-mx" },
  { slug: "campeon-de-campeones-mx", name: "Campeón de Campeones", area: "México", apiQuery: "Campeon de Campeones", pais: "Mexico", alias: ["Supercopa MX", "Super Cup"], padre: "liga-mx", etiqueta: "Campeón de Campeones" },
  { slug: "concacaf-champions-cup", name: "Concacaf Champions Cup", area: "Norteamérica", apiQuery: "CONCACAF Champions Cup", alias: ["CONCACAF Champions League", "CONCACAF", "Champions Cup"] },
  { slug: "leagues-cup", name: "Leagues Cup", area: "Norteamérica", apiQuery: "Leagues Cup" },
  { slug: "recopa-sudamericana", logo: "/logos/recopa-sudamericana.png", name: "Recopa Sudamericana", area: "Sudamérica", apiQuery: "CONMEBOL Recopa", alias: ["Recopa Sudamericana", "Recopa"] },
  { slug: "supercopa-uefa", logo: "/logos/supercopa-uefa.png", name: "Supercopa de Europa", area: "Europa", apiQuery: "UEFA Super Cup", alias: ["Super Cup", "UEFA Supercup"] },
  { slug: "mundial-de-clubes", name: "Mundial de Clubes", area: "Mundo", apiQuery: "FIFA Club World Cup", alias: ["Club World Cup", "FIFA Club World Cup"] },
  { slug: "copa-intercontinental", name: "Copa Intercontinental", area: "Mundo", apiQuery: "FIFA Intercontinental Cup", alias: ["Intercontinental Cup", "Intercontinental", "Copa Intercontinental"], logo: "/logos/copa-intercontinental.svg" },
  { slug: "mundial", name: "Mundial", area: "Selecciones", apiQuery: "World Cup", apiId: 1635 },
  { slug: "eurocopa", name: "Eurocopa", area: "Selecciones", apiQuery: "Euro Championship", apiId: 4188, edicionCada: 4, edicionBase: 2024 },
  { slug: "nations-league", name: "UEFA Nations League", area: "Selecciones", apiQuery: "UEFA Nations League", alias: ["Nations League"] },
  { slug: "repechaje-mundial", name: "Repechaje del Mundial", area: "Selecciones", apiQuery: "Intercontinental Play-offs", alias: ["World Cup - Qualification Intercontinental Play-offs", "World Cup - Qualification Intercontinental", "Inter-confederation play-offs"] },
  { slug: "copa-america", name: "Copa América", area: "Selecciones", apiQuery: "Copa America", apiId: 8443, edicionCada: 4, edicionBase: 2024 },

  // Argentina: ascensos y copa. Se buscan por nombre y país; los ids se completan al descubrirlos.
  { slug: "primera-nacional", name: "Primera Nacional", area: "Argentina", apiQuery: "Primera Nacional", pais: "Argentina", padre: "liga-profesional-argentina" },
  // La Primera B Metropolitana no está en Highlightly (revisado en diciembre de
  // 2026): sale de los datos públicos de ESPN, que no son oficiales (lib/espn.ts).
  { slug: "primera-b-metro", name: "Primera B Metropolitana", area: "Argentina", pais: "Argentina", padre: "liga-profesional-argentina", etiqueta: "B Metro", fuente: "espn", espnLiga: "arg.3" },
  { slug: "torneo-federal-a", name: "Torneo Federal A", area: "Argentina", apiQuery: "Torneo Federal A", pais: "Argentina", apiId: 114818, padre: "liga-profesional-argentina", etiqueta: "Federal A" },
  { slug: "primera-c", name: "Primera C", area: "Argentina", apiQuery: "Primera C", pais: "Argentina", alias: ["Primera C Metropolitana"], padre: "liga-profesional-argentina" },
  // Supercopas y trofeos de Argentina: dentro de la liga, como opción.
  { slug: "supercopa-argentina", logo: "/logos/supercopa-argentina.png", name: "Supercopa Argentina", area: "Argentina", apiQuery: "Supercopa Argentina", pais: "Argentina", alias: ["Super Cup"], padre: "liga-profesional-argentina", etiqueta: "Supercopa Argentina" },
  { slug: "trofeo-de-campeones", logo: "/logos/trofeo-de-campeones.png", name: "Trofeo de Campeones", area: "Argentina", apiQuery: "Trofeo de Campeones", pais: "Argentina", alias: ["Trofeo de Campeones de la Liga Profesional", "Trofeo de Campeones de la Superliga"], padre: "liga-profesional-argentina", etiqueta: "Trofeo de Campeones" },
  { slug: "supercopa-internacional", logo: "/logos/supercopa-internacional.png", name: "Supercopa Internacional", area: "Argentina", apiQuery: "Supercopa Internacional", pais: "Argentina", alias: ["Supercopa Internacional de la AFA"], padre: "liga-profesional-argentina", etiqueta: "Supercopa Internacional" },
  { slug: "copa-argentina", name: "Copa Argentina", area: "Argentina", apiQuery: "Copa Argentina", pais: "Argentina", padre: "liga-profesional-argentina" },

  // Primeras divisiones de Sudamérica.
  { slug: "liga-uruguaya", name: "Primera División de Uruguay – Apertura", area: "Uruguay", apiQuery: "Primera Division", pais: "Uruguay", alias: ["Primera División", "Liga AUF Uruguaya", "Liga AUF"], apiId: 228852, etiqueta: "Apertura" },
  { slug: "liga-uruguaya-clausura", name: "Primera División de Uruguay – Clausura", area: "Uruguay", apiQuery: "Division", pais: "Uruguay", apiId: 230554, padre: "liga-uruguaya", etiqueta: "Clausura" },
  { slug: "liga-chilena", name: "Primera División de Chile", area: "Chile", apiQuery: "Primera Division", pais: "Chile", alias: ["Primera División", "Liga de Primera"], apiId: 226299, etiqueta: "Primera División" },
  { slug: "liga-colombiana", name: "Liga BetPlay de Colombia", area: "Colombia", apiQuery: "Primera A", pais: "Colombia", alias: ["Primera A", "Liga BetPlay", "Liga Dimayor"], etiqueta: "Primera A" },
  { slug: "liga-paraguaya", name: "Primera División de Paraguay – Apertura", area: "Paraguay", apiQuery: "Primera Division", pais: "Paraguay", alias: ["Division Profesional", "Primera División"], apiId: 213534, etiqueta: "Apertura" },
  { slug: "liga-paraguaya-clausura", name: "Primera División de Paraguay – Clausura", area: "Paraguay", apiQuery: "Division", pais: "Paraguay", apiId: 215236, padre: "liga-paraguaya", etiqueta: "Clausura" },
  { slug: "liga-peruana", name: "Liga 1 de Perú", area: "Perú", apiQuery: "Liga 1", pais: "Peru", alias: ["Liga 1", "Primera División"], apiId: 239915, etiqueta: "Liga 1" },
  { slug: "liga-ecuatoriana", name: "Liga Pro de Ecuador", area: "Ecuador", apiQuery: "Liga Pro", pais: "Ecuador", alias: ["Liga Pro", "LigaPro Serie A", "Serie A"], etiqueta: "Liga Pro" },
  { slug: "liga-boliviana", name: "Primera División de Bolivia", area: "Bolivia", apiQuery: "Division Profesional", pais: "Bolivia", alias: ["Division Profesional", "Primera División", "Liga de Futbol Profesional Boliviano"], apiId: 293528, etiqueta: "Primera División" },
  { slug: "liga-venezolana", name: "Liga FUTVE de Venezuela", area: "Venezuela", apiQuery: "Liga FUTVE", pais: "Venezuela", alias: ["Liga FUTVE", "Primera División"], apiId: 255233, etiqueta: "Primera División" },

  // Copas nacionales.
  { slug: "copa-do-brasil", name: "Copa do Brasil", area: "Brasil", apiQuery: "Copa do Brasil", pais: "Brazil", padre: "brasileirao" },
  { slug: "fa-cup", name: "FA Cup", area: "Inglaterra", apiQuery: "FA Cup", pais: "England", padre: "premier-league" },
  { slug: "carabao-cup", name: "Carabao Cup", area: "Inglaterra", apiQuery: "EFL Cup", pais: "England", alias: ["League Cup", "Carabao Cup"], apiId: 41632, padre: "premier-league" },
  { slug: "copa-del-rey", name: "Copa del Rey", area: "España", apiQuery: "Copa del Rey", pais: "Spain", padre: "laliga" },
  { slug: "coppa-italia", name: "Coppa Italia", area: "Italia", apiQuery: "Coppa Italia", pais: "Italy", padre: "serie-a" },
  { slug: "dfb-pokal", name: "DFB-Pokal", area: "Alemania", apiQuery: "DFB Pokal", pais: "Germany", padre: "bundesliga" },
  { slug: "coupe-de-france", name: "Copa de Francia", area: "Francia", apiQuery: "Coupe de France", pais: "France", padre: "ligue-1" },
  { slug: "taca-de-portugal", name: "Taça de Portugal", area: "Portugal", apiQuery: "Taca de Portugal", pais: "Portugal", alias: ["Taça de Portugal", "Cup"], apiId: 82480, padre: "primeira-liga" },
  { slug: "knvb-beker", name: "Copa de los Países Bajos", area: "Países Bajos", apiQuery: "KNVB Beker", pais: "Netherlands", padre: "eredivisie" },
  { slug: "copa-uruguay", name: "Copa Uruguay", area: "Uruguay", apiQuery: "Copa Uruguay", pais: "Uruguay", padre: "liga-uruguaya" },
  { slug: "copa-chile", name: "Copa Chile", area: "Chile", apiQuery: "Copa Chile", pais: "Chile", padre: "liga-chilena" },
  { slug: "copa-colombia", name: "Copa Colombia", area: "Colombia", apiQuery: "Copa Colombia", pais: "Colombia", padre: "liga-colombiana" },
  { slug: "copa-paraguay", name: "Copa Paraguay", area: "Paraguay", apiQuery: "Copa Paraguay", pais: "Paraguay", alias: ["Copa de Primera"], padre: "liga-paraguaya" },
  { slug: "copa-ecuador", name: "Copa Ecuador", area: "Ecuador", apiQuery: "Copa Ecuador", pais: "Ecuador", alias: ["Copa Ecuador"], padre: "liga-ecuatoriana" },
  { slug: "copa-venezuela", name: "Copa Venezuela", area: "Venezuela", apiQuery: "Copa Venezuela", pais: "Venezuela", alias: ["Copa Venezuela"], padre: "liga-venezolana" },
  { slug: "copa-bolivia", name: "Copa de la División Profesional (Bolivia)", area: "Bolivia", apiQuery: "Copa Bolivia", pais: "Bolivia", alias: ["Copa de la División Profesional"], apiId: 821148, padre: "liga-boliviana", etiqueta: "Copa" },
  // Segundas divisiones: sirven para que «Carrera de futbolista» arranque en la B del país elegido.
  { slug: "brasileirao-serie-b", name: "Brasileirão Serie B", area: "Brasil", apiQuery: "Serie B", pais: "Brazil", alias: ["Serie B"], padre: "brasileirao", etiqueta: "Serie B" },
  { slug: "championship", name: "Championship", area: "Inglaterra", apiQuery: "Championship", pais: "England", alias: ["EFL Championship"], padre: "premier-league" },
  { slug: "laliga-2", name: "LaLiga 2", area: "España", apiQuery: "La Liga 2", pais: "Spain", alias: ["Segunda División", "LaLiga2", "LaLiga Hypermotion"], apiId: 120775, padre: "laliga" },
  { slug: "serie-b", name: "Serie B", area: "Italia", apiQuery: "Serie B", pais: "Italy", alias: ["Serie B"], padre: "serie-a" },
  { slug: "2-bundesliga", name: "2. Bundesliga", area: "Alemania", apiQuery: "2. Bundesliga", pais: "Germany", alias: ["2. Bundesliga", "Bundesliga 2"], padre: "bundesliga" },
  { slug: "ligue-2", name: "Ligue 2", area: "Francia", apiQuery: "Ligue 2", pais: "France", alias: ["Ligue 2"], padre: "ligue-1" },
  { slug: "liga-portugal-2", name: "Liga Portugal 2", area: "Portugal", apiQuery: "Liga Portugal 2", pais: "Portugal", alias: ["Segunda Liga", "Liga Portugal 2"], padre: "primeira-liga" },
  { slug: "eerste-divisie", name: "Eerste Divisie", area: "Países Bajos", apiQuery: "Eerste Divisie", pais: "Netherlands", alias: ["Eerste Divisie"], padre: "eredivisie" },
  { slug: "segunda-uruguay", name: "Segunda División de Uruguay", area: "Uruguay", apiQuery: "Segunda Division", pais: "Uruguay", alias: ["Segunda División", "Segunda División Profesional"], apiId: 229703, padre: "liga-uruguaya", etiqueta: "Segunda División" },
  { slug: "primera-b-chile", name: "Primera B de Chile", area: "Chile", apiQuery: "Primera B", pais: "Chile", alias: ["Primera B", "Ascenso"], padre: "liga-chilena", etiqueta: "Primera B" },
  { slug: "primera-b-colombia", name: "Primera B de Colombia", area: "Colombia", apiQuery: "Primera B", pais: "Colombia", alias: ["Primera B", "Torneo BetPlay"], padre: "liga-colombiana", etiqueta: "Primera B" },
];

/** Dirección pública del sitio, para el sitemap y los enlaces al compartir. */
export const SITE_URL = "https://golero.net";

/** Las que van en el menú de ligas: todas menos las copas y torneos que viven dentro de otra. */
export function esPrincipal(slug: string): boolean {
  return !competitions.find((c) => c.slug === slug)?.padre;
}

/**
 * Las opciones del selector de una liga: la liga y lo que cuelga de ella
 * (Clausura, divisiones de ascenso, copas nacionales).
 */
export function familiaDe(slug: string): Array<{ slug: string; etiqueta: string }> {
  const raiz = competitions.find((c) => c.slug === slug)?.padre ?? slug;
  const madre = competitions.find((c) => c.slug === raiz);
  // Primero los torneos de la liga (Clausura), después las divisiones de
  // ascenso y al final las copas.
  const esCopa = (c: SeedCompetition) => /copa|cup|pokal|coppa|ta[cç]a|beker|coupe/i.test(c.name);
  const hijas = competitions
    .filter((c) => c.padre === raiz)
    .map((c, i) => ({ c, i, peso: c.etiqueta === "Clausura" ? 0 : esCopa(c) ? 2 : 1 }))
    .sort((a, b) => a.peso - b.peso || a.i - b.i)
    .map((x) => x.c);
  if (!madre || hijas.length === 0) return [];
  return [
    { slug: madre.slug, etiqueta: madre.etiqueta ?? "Liga" },
    ...hijas.map((h) => ({ slug: h.slug, etiqueta: h.etiqueta ?? h.name })),
  ];
}

/** País (con el nombre de la API, en inglés) de las zonas de las ligas nacionales. */
const PAIS_DE_ZONA: Record<string, string> = {
  Argentina: "Argentina", Brasil: "Brazil", Inglaterra: "England", España: "Spain", Italia: "Italy",
  Alemania: "Germany", Francia: "France", Portugal: "Portugal", "Países Bajos": "Netherlands",
  Uruguay: "Uruguay", Chile: "Chile", Colombia: "Colombia", Paraguay: "Paraguay", Perú: "Peru",
  Ecuador: "Ecuador", Bolivia: "Bolivia", Venezuela: "Venezuela", México: "Mexico",
};

/**
 * El país de una competición nacional, o null si es internacional (copas
 * continentales, selecciones) o de varios países (MLS).
 */
export function paisDeCompeticion(slug: string): string | null {
  const c = competitions.find((x) => x.slug === slug);
  if (!c) return null;
  return c.pais ?? PAIS_DE_ZONA[c.area] ?? null;
}
