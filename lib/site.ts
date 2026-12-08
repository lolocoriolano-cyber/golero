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
];

export type SeedCompetition = {
  slug: string;
  name: string;
  area: string;
  /** Nombre con el que se la busca en la API, cuando difiere del que mostramos. */
  apiQuery?: string;
  /**
   * Id en la API. Se completa a mano después de revisar los candidatos que
   * deja `scripts/sync.ts --task=discover`; una vez puesto, no gasta consultas.
   */
  apiId?: number;
};

/** Las competiciones que seguimos, en orden de prioridad. */
export const competitions: SeedCompetition[] = [
  { slug: "liga-profesional-argentina", name: "Liga Profesional Argentina", area: "Argentina", apiQuery: "Liga Profesional" },
  { slug: "copa-libertadores", name: "Copa Libertadores", area: "Sudamérica", apiQuery: "CONMEBOL Libertadores" },
  { slug: "copa-sudamericana", name: "Copa Sudamericana", area: "Sudamérica", apiQuery: "CONMEBOL Sudamericana" },
  { slug: "champions-league", name: "UEFA Champions League", area: "Europa", apiQuery: "UEFA Champions League" },
  { slug: "europa-league", name: "UEFA Europa League", area: "Europa", apiQuery: "UEFA Europa League" },
  { slug: "premier-league", name: "Premier League", area: "Inglaterra", apiQuery: "Premier League" },
  { slug: "laliga", name: "LaLiga", area: "España", apiQuery: "La Liga" },
  { slug: "serie-a", name: "Serie A", area: "Italia", apiQuery: "Serie A" },
  { slug: "bundesliga", name: "Bundesliga", area: "Alemania", apiQuery: "Bundesliga" },
  { slug: "ligue-1", name: "Ligue 1", area: "Francia", apiQuery: "Ligue 1" },
  { slug: "brasileirao", name: "Brasileirão", area: "Brasil", apiQuery: "Brasileirao" },
  { slug: "mls", name: "MLS", area: "Estados Unidos y Canadá", apiQuery: "Major League Soccer" },
  { slug: "mundial", name: "Mundial", area: "Selecciones", apiQuery: "World Cup" },
  { slug: "eurocopa", name: "Eurocopa", area: "Selecciones", apiQuery: "Euro Championship" },
  { slug: "copa-america", name: "Copa América", area: "Selecciones", apiQuery: "Copa America" },
];
