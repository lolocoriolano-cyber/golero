/**
 * Zonas de la tabla: qué puestos clasifican a cada copa, a playoffs, o
 * descienden. Highlightly no trae este dato, así que se carga acá a mano a
 * partir de los reglamentos de cada liga (temporada 2026 y 2026/27). Cuando
 * un cupo no sale de la posición en la tabla que muestra la API (promedios,
 * campeones de período), no se pinta.
 *
 * Los cupos son los de la tabla tal como está: si un equipo ya clasificó por
 * otra vía (copa nacional, campeón de otro torneo), el cupo se corre al
 * siguiente, y eso no se refleja acá. La página lo aclara debajo de la tabla.
 */

export type Zona = { color: string; texto: string };

const Z = {
  libertadores: { color: "#2563eb", texto: "Copa Libertadores (fase de grupos)" },
  libertadoresPrevia: { color: "#38bdf8", texto: "Copa Libertadores (fase previa / repechaje)" },
  libertadoresPlayoff: { color: "#38bdf8", texto: "Copa Libertadores (directo o por playoff)" },
  sudamericana: { color: "#f97316", texto: "Copa Sudamericana" },
  champions: { color: "#2563eb", texto: "Champions League" },
  championsPrevia: { color: "#38bdf8", texto: "Champions League (fase previa)" },
  europa: { color: "#f97316", texto: "Europa League" },
  conference: { color: "#22c55e", texto: "Conference League" },
  playoffs: { color: "#2563eb", texto: "Clasifica a los playoffs" },
  wildcard: { color: "#38bdf8", texto: "Wild card de playoffs" },
  hexagonal: { color: "#2563eb", texto: "Hexagonal por el título y la Libertadores" },
  cuadrangular: { color: "#f97316", texto: "Cuadrangular por la Sudamericana" },
  hexagonalDescenso: { color: "#eab308", texto: "Hexagonal por el descenso" },
  finalAscenso: { color: "#16a34a", texto: "Final por el primer ascenso" },
  ascenso: { color: "#16a34a", texto: "Ascenso" },
  playoffAscenso: { color: "#86efac", texto: "Reducido / playoff por el ascenso" },
  playoffDescenso: { color: "#eab308", texto: "Playoff por la permanencia" },
  descenso: { color: "#ef4444", texto: "Descenso" },
  campeonApCl: { color: "#2563eb", texto: "Campeón del torneo: Copa Libertadores (fase de grupos)" },
  campeonUruguay: { color: "#2563eb", texto: "Campeón del torneo: juega la definición del Campeonato Uruguayo" },
  segundaFase: { color: "#2563eb", texto: "Clasifica a la segunda fase (por el título)" },
  zonaCampeonato: { color: "#2563eb", texto: "Zona Campeonato (primer ascenso)" },
  revalida: { color: "#eab308", texto: "Reválida (segundo ascenso y permanencia)" },
  desafiliacion: { color: "#ef4444", texto: "Partido por la desafiliación" },
  liguilla: { color: "#86efac", texto: "Liguilla por el segundo ascenso" },
  cuadrangularesAscenso: { color: "#86efac", texto: "Cuadrangulares por el ascenso" },
  liguillaMx: { color: "#2563eb", texto: "Liguilla (cuartos de final)" },
} satisfies Record<string, Zona>;

/**
 * Una regla: los puestos `desde`…`hasta` (contando desde arriba; los
 * negativos cuentan desde abajo: -1 es el último) de las tablas cuyo nombre
 * cumple `fase`. Sin `fase`, vale para todas las tablas de la liga.
 */
type Regla = { fase?: RegExp; desde: number; hasta: number; zona: Zona; /** Solo si la tabla tiene esta cantidad de equipos. */ total?: number };

/** Tablas de la fase regular (no grupos ni rondas finales). */
/** Federal A: las zonas de la primera etapa sí se llaman «Group», las etapas siguientes no. */
const primeraEtapa = /^(?!.*(campeonato|championship|r[eé]v[aá]lida|second|segunda|final|play)).*$/i;
const regular = /^(?!.*(group|grupo|second|segunda fase|semi|quadrang|cuadrang|hexagon|final|play)).*$/i;

const anual = /anual|annual/i;
const apCl = /apertura|clausura/i;

/** Ligas europeas de 20 con 4 a Champions (Inglaterra, España, Italia). */
const europa20: Regla[] = [
  { desde: 1, hasta: 4, zona: Z.champions },
  { desde: 5, hasta: 5, zona: Z.europa },
  { desde: 6, hasta: 6, zona: Z.conference },
  { desde: -3, hasta: -1, zona: Z.descenso },
];

const REGLAS: Record<string, Regla[]> = {
  // Argentina 2026: en cada zona del Apertura y del Clausura, los 8 primeros
  // a los playoffs. La Tabla Anual da 3 lugares a la Libertadores (1.° y 2.°
  // a grupos, 3.° a la fase previa), los 6 siguientes a la Sudamericana y
  // el último desciende (el otro descenso es por promedios).
  "liga-profesional-argentina": [
    { fase: anual, desde: 1, hasta: 2, zona: Z.libertadores },
    { fase: anual, desde: 3, hasta: 3, zona: Z.libertadoresPrevia },
    { fase: anual, desde: 4, hasta: 9, zona: Z.sudamericana },
    { fase: anual, desde: -1, hasta: -1, zona: Z.descenso },
    { fase: apCl, desde: 1, hasta: 8, zona: Z.playoffs },
  ],
  // Primera Nacional 2026: dos zonas de 18. El 1.° de cada zona juega la
  // final por el primer ascenso, del 2.° al 8.° el Reducido y bajan los dos últimos.
  "primera-nacional": [
    { desde: 1, hasta: 1, zona: Z.finalAscenso },
    { desde: 2, hasta: 8, zona: Z.playoffAscenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  // Brasileirão 2026: 1.° al 4.° a grupos de la Libertadores, 5.° a la fase
  // previa, 6.° al 11.° a la Sudamericana y bajan cuatro.
  brasileirao: [
    { desde: 1, hasta: 4, zona: Z.libertadores },
    { desde: 5, hasta: 5, zona: Z.libertadoresPrevia },
    { desde: 6, hasta: 11, zona: Z.sudamericana },
    { desde: -4, hasta: -1, zona: Z.descenso },
  ],
  // Chile 2026 (16 equipos): 1.° y 2.° a grupos, el 3.° juega con el campeón
  // de la Copa Chile por el Chile 4, 4.° al 6.° a la Sudamericana, bajan dos.
  "liga-chilena": [
    { desde: 1, hasta: 2, zona: Z.libertadores },
    { desde: 3, hasta: 3, zona: Z.libertadoresPrevia },
    { desde: 4, hasta: 6, zona: Z.sudamericana },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  // Ecuador 2026, fase inicial de 30 fechas: 1.° al 6.° al hexagonal por el
  // título, 7.° al 10.° al cuadrangular por la Sudamericana, el resto al
  // hexagonal del descenso.
  "liga-ecuatoriana": [
    { fase: /^(?!.*(hexagonal|cuadrangular|quadrangular|hexagon)).*$/i, desde: 1, hasta: 6, zona: Z.hexagonal },
    { fase: /^(?!.*(hexagonal|cuadrangular|quadrangular|hexagon)).*$/i, desde: 7, hasta: 10, zona: Z.cuadrangular },
    { fase: /^(?!.*(hexagonal|cuadrangular|quadrangular|hexagon)).*$/i, desde: -6, hasta: -1, zona: Z.hexagonalDescenso },
  ],
  // Perú 2026, tabla acumulada: el campeón y del 2.° al 4.° por playoffs a
  // la Libertadores, del 5.° al 8.° a la Sudamericana, bajan tres.
  "liga-peruana": [
    { fase: /acumul|aggregate|overall/i, desde: 1, hasta: 4, zona: Z.libertadoresPlayoff },
    { fase: /acumul|aggregate|overall/i, desde: 5, hasta: 8, zona: Z.sudamericana },
    { fase: /acumul|aggregate|overall/i, desde: -3, hasta: -1, zona: Z.descenso },
  ],
  // Colombia: en el Apertura y el Clausura, los 8 primeros a la fase final.
  "liga-colombiana": [{ fase: /^(?!.*(group|grupo|cuadrangular|reclasif)).*$/i, desde: 1, hasta: 8, zona: Z.playoffs }],
  // Liga MX (Apertura y Clausura): desde 2026 no hay Play-In; los 8 primeros
  // van a la Liguilla (cuartos de final). No hay descenso.
  "liga-mx": [{ fase: regular, desde: 1, hasta: 8, zona: Z.liguillaMx }],
  // MLS: en cada conferencia, del 1.° al 7.° a playoffs y 8.° y 9.° al wild card.
  mls: [
    { desde: 1, hasta: 7, zona: Z.playoffs },
    { desde: 8, hasta: 9, zona: Z.wildcard },
  ],

  // Primera C 2026: dos zonas de 14. El 1.° juega la final por el primer
  // ascenso, del 2.° al 7.° el Reducido y el último el partido por la desafiliación.
  "primera-c": [
    { desde: 1, hasta: 1, zona: Z.finalAscenso },
    { desde: 2, hasta: 7, zona: Z.playoffAscenso },
    { desde: -1, hasta: -1, zona: Z.desafiliacion },
  ],
  // Promocional Amateur (la ex Primera D): el 1.° de cada zona juega la final
  // por el ascenso directo; del 2.° al 4.°, el Reducido.
  "primera-d": [
    { desde: 1, hasta: 1, zona: Z.finalAscenso },
    { desde: 2, hasta: 4, zona: Z.playoffAscenso },
  ],
  // Federal A 2026: cuatro zonas; pasan a la Zona Campeonato los 5 primeros
  // de la zona de 10 y los 4 primeros de las de 9 (más el mejor tercero, que
  // depende de las otras zonas). El resto va a la Reválida.
  "torneo-federal-a": [
    { fase: primeraEtapa, desde: 1, hasta: 5, zona: Z.zonaCampeonato, total: 10 },
    { fase: primeraEtapa, desde: 1, hasta: 4, zona: Z.zonaCampeonato },
    { fase: primeraEtapa, desde: 5, hasta: -1, zona: Z.revalida },
  ],
  // Serie B de Brasil 2026: 1.° y 2.° suben, del 3.° al 6.° playoffs, bajan cuatro.
  "brasileirao-serie-b": [
    { desde: 1, hasta: 2, zona: Z.ascenso },
    { desde: 3, hasta: 6, zona: Z.playoffAscenso },
    { desde: -4, hasta: -1, zona: Z.descenso },
  ],
  // Uruguay: Apertura y Clausura son torneos aparte; el campeón de cada uno
  // juega la definición del Uruguayo. Las copas salen de la Tabla Anual y el
  // descenso de los promedios, que la API no trae.
  "liga-uruguaya": [{ fase: regular, desde: 1, hasta: 1, zona: Z.campeonUruguay }],
  "liga-uruguaya-clausura": [{ fase: regular, desde: 1, hasta: 1, zona: Z.campeonUruguay }],
  // Segunda de Uruguay 2026, Tabla Anual: 1.° y 2.° suben, del 3.° al 6.° playoffs por el tercer ascenso.
  "segunda-uruguay": [
    { fase: regular, desde: 1, hasta: 2, zona: Z.ascenso },
    { fase: regular, desde: 3, hasta: 6, zona: Z.playoffAscenso },
  ],
  // Paraguay: el campeón del Apertura y el del Clausura van a la Libertadores.
  // El resto de los cupos sale de la tabla acumulada y el descenso de los promedios.
  "liga-paraguaya": [{ fase: regular, desde: 1, hasta: 1, zona: Z.campeonApCl }],
  "liga-paraguaya-clausura": [{ fase: regular, desde: 1, hasta: 1, zona: Z.campeonApCl }],
  // Bolivia 2026 (16 equipos, todos contra todos): 1.° y 2.° a grupos, 3.° a
  // la fase previa, del 4.° al 6.° a la Sudamericana, el 15.° a la promoción y baja el último.
  "liga-boliviana": [
    { desde: 1, hasta: 2, zona: Z.libertadores },
    { desde: 3, hasta: 3, zona: Z.libertadoresPrevia },
    { desde: 4, hasta: 6, zona: Z.sudamericana },
    { desde: -2, hasta: -2, zona: Z.playoffDescenso },
    { desde: -1, hasta: -1, zona: Z.descenso },
  ],
  // Venezuela: en la primera fase del Apertura y del Clausura, los 8 primeros
  // pasan a la segunda fase (dos grupos de 4).
  "liga-venezolana": [{ fase: regular, desde: 1, hasta: 8, zona: Z.segundaFase }],
  // Primera B de Chile 2026 (16): el 1.° sube, del 2.° al 8.° la Liguilla, baja el último.
  "primera-b-chile": [
    { desde: 1, hasta: 1, zona: Z.ascenso },
    { desde: 2, hasta: 8, zona: Z.liguilla },
    { desde: -1, hasta: -1, zona: Z.descenso },
  ],
  // Primera B de Colombia: en cada semestre, los 8 primeros a los cuadrangulares.
  "primera-b-colombia": [{ fase: regular, desde: 1, hasta: 8, zona: Z.cuadrangularesAscenso }],
  // Liga Portugal 2 2026/27: 1.° y 2.° suben, el 3.° juega el playoff con el
  // 16.° de la Primeira, el 16.° el playoff con la Liga 3 y bajan dos.
  "liga-portugal-2": [
    { desde: 1, hasta: 2, zona: Z.ascenso },
    { desde: 3, hasta: 3, zona: Z.playoffAscenso },
    { desde: -3, hasta: -3, zona: Z.playoffDescenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  // Eerste Divisie 2026/27: 1.° y 2.° suben. Los playoffs dependen de los
  // campeones de período, que la tabla no muestra; no hay descenso.
  "eerste-divisie": [{ desde: 1, hasta: 2, zona: Z.ascenso }],

  // Europa, con los cupos por país de la temporada 2026/27.
  "premier-league": europa20,
  laliga: europa20,
  "serie-a": europa20,
  bundesliga: [
    { desde: 1, hasta: 4, zona: Z.champions },
    { desde: 5, hasta: 5, zona: Z.europa },
    { desde: 6, hasta: 6, zona: Z.conference },
    { desde: -3, hasta: -3, zona: Z.playoffDescenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  "ligue-1": [
    { desde: 1, hasta: 3, zona: Z.champions },
    { desde: 4, hasta: 4, zona: Z.championsPrevia },
    { desde: 5, hasta: 5, zona: Z.europa },
    { desde: 6, hasta: 6, zona: Z.conference },
    { desde: -3, hasta: -3, zona: Z.playoffDescenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  "primeira-liga": [
    { desde: 1, hasta: 1, zona: Z.champions },
    { desde: 2, hasta: 2, zona: Z.championsPrevia },
    { desde: 3, hasta: 3, zona: Z.europa },
    { desde: 4, hasta: 4, zona: Z.conference },
    { desde: -3, hasta: -3, zona: Z.playoffDescenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  eredivisie: [
    { desde: 1, hasta: 1, zona: Z.champions },
    { desde: 2, hasta: 2, zona: Z.championsPrevia },
    { desde: 3, hasta: 3, zona: Z.europa },
    { desde: 4, hasta: 4, zona: Z.conference },
    { desde: -3, hasta: -3, zona: Z.playoffDescenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  championship: [
    { desde: 1, hasta: 2, zona: Z.ascenso },
    { desde: 3, hasta: 6, zona: Z.playoffAscenso },
    { desde: -3, hasta: -1, zona: Z.descenso },
  ],
  "laliga-2": [
    { desde: 1, hasta: 2, zona: Z.ascenso },
    { desde: 3, hasta: 6, zona: Z.playoffAscenso },
    { desde: -4, hasta: -1, zona: Z.descenso },
  ],
  "serie-b": [
    { desde: 1, hasta: 2, zona: Z.ascenso },
    { desde: 3, hasta: 8, zona: Z.playoffAscenso },
    { desde: -4, hasta: -4, zona: Z.playoffDescenso },
    { desde: -3, hasta: -1, zona: Z.descenso },
  ],
  "2-bundesliga": [
    { desde: 1, hasta: 2, zona: Z.ascenso },
    { desde: 3, hasta: 3, zona: Z.playoffAscenso },
    { desde: -3, hasta: -3, zona: Z.playoffDescenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
  "ligue-2": [
    { desde: 1, hasta: 2, zona: Z.ascenso },
    { desde: 3, hasta: 5, zona: Z.playoffAscenso },
    { desde: -3, hasta: -3, zona: Z.playoffDescenso },
    { desde: -2, hasta: -1, zona: Z.descenso },
  ],
};

/** ¿Hay colores cargados para esta competición? */
export function tieneZonas(slug: string): boolean {
  return Boolean(REGLAS[slug]);
}

/**
 * La zona de un puesto. `grupo` es el nombre completo de la tabla como lo
 * manda la API («Apertura - Group A», «Tabla Anual»); `total`, cuántos
 * equipos tiene esa tabla.
 */
export function zonaDe(slug: string, grupo: string, posicion: number, total: number): Zona | null {
  const reglas = REGLAS[slug];
  if (!reglas) return null;
  for (const r of reglas) {
    if (r.fase && !r.fase.test(grupo)) continue;
    if (r.total && r.total !== total) continue;
    const desde = r.desde > 0 ? r.desde : total + r.desde + 1;
    const hasta = r.hasta > 0 ? r.hasta : total + r.hasta + 1;
    if (posicion >= desde && posicion <= hasta) return r.zona;
  }
  return null;
}
