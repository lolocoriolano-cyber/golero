/**
 * Zonas de la tabla: qué puestos clasifican a cada copa, a playoffs, o
 * descienden. Highlightly no trae este dato, así que se carga acá a mano a
 * partir de los reglamentos de cada liga (temporada 2026 y 2026/27). Solo
 * están las ligas cuyo reglamento se revisó; las demás se ven sin colores.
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
} satisfies Record<string, Zona>;

/**
 * Una regla: los puestos `desde`…`hasta` (contando desde arriba; los
 * negativos cuentan desde abajo: -1 es el último) de las tablas cuyo nombre
 * cumple `fase`. Sin `fase`, vale para todas las tablas de la liga.
 */
type Regla = { fase?: RegExp; desde: number; hasta: number; zona: Zona };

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
  // MLS: en cada conferencia, del 1.° al 7.° a playoffs y 8.° y 9.° al wild card.
  mls: [
    { desde: 1, hasta: 7, zona: Z.playoffs },
    { desde: 8, hasta: 9, zona: Z.wildcard },
  ],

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
    const desde = r.desde > 0 ? r.desde : total + r.desde + 1;
    const hasta = r.hasta > 0 ? r.hasta : total + r.hasta + 1;
    if (posicion >= desde && posicion <= hasta) return r.zona;
  }
  return null;
}
