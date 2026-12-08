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
   * Id en la API. Se completa a mano después de revisar los candidatos que
   * deja `scripts/sync.ts --task=discover`; una vez puesto, no gasta consultas.
   */
  apiId?: number;
};

/** Las competiciones que seguimos, en orden de prioridad. */
export const competitions: SeedCompetition[] = [
  { slug: "liga-profesional-argentina", name: "Liga Profesional Argentina", area: "Argentina", apiQuery: "Liga Profesional", apiId: 109712 },
  { slug: "copa-libertadores", name: "Copa Libertadores", area: "Sudamérica", apiQuery: "CONMEBOL Libertadores", apiId: 11847 },
  { slug: "copa-sudamericana", name: "Copa Sudamericana", area: "Sudamérica", apiQuery: "CONMEBOL Sudamericana", apiId: 10145 },
  { slug: "champions-league", name: "UEFA Champions League", area: "Europa", apiQuery: "UEFA Champions League", apiId: 2486 },
  { slug: "europa-league", name: "UEFA Europa League", area: "Europa", apiQuery: "UEFA Europa League", apiId: 3337 },
  { slug: "premier-league", name: "Premier League", area: "Inglaterra", apiQuery: "Premier League", apiId: 33973 },
  { slug: "laliga", name: "LaLiga", area: "España", apiQuery: "La Liga", apiId: 119924 },
  { slug: "serie-a", name: "Serie A", area: "Italia", apiQuery: "Serie A", apiId: 115669 },
  { slug: "bundesliga", name: "Bundesliga", area: "Alemania", apiQuery: "Bundesliga", apiId: 67162 },
  { slug: "ligue-1", name: "Ligue 1", area: "Francia", apiQuery: "Ligue 1", apiId: 52695 },
  { slug: "brasileirao", name: "Brasileirão", area: "Brasil", apiQuery: "Serie A", apiId: 61205 },
  { slug: "mls", name: "MLS", area: "Estados Unidos y Canadá", apiQuery: "Major League Soccer", apiId: 216087 },
  { slug: "mundial", name: "Mundial", area: "Selecciones", apiQuery: "World Cup", apiId: 1635 },
  { slug: "eurocopa", name: "Eurocopa", area: "Selecciones", apiQuery: "Euro Championship", apiId: 4188 },
  { slug: "copa-america", name: "Copa América", area: "Selecciones", apiQuery: "Copa America", apiId: 8443 },
];

/** Dirección pública del sitio, para el sitemap y los enlaces al compartir. */
export const SITE_URL = "https://golero.net";
