/**
 * Equipos «grandes»: solo sus partidos se publican en Instagram (resultados,
 * goles en vivo y previas). Se reconocen por su id en Golero o por el nombre,
 * así sirven aunque la API cambie un poco cómo los escribe.
 */
const IDS = new Set<number>([
  370969, // River Plate
  384585, // Boca Juniors
  371820, // Racing Club
  386287, // Independiente
  392244, // San Lorenzo
  43334, // Manchester City
  450963, // Barcelona
]);

const NOMBRES: RegExp[] = [
  /^river plate$/,
  /^boca juniors$/,
  /^racing club$/,
  /^independiente$/,
  /^san lorenzo( de almagro)?$/,
  /^argentina$/,
  /^real madrid$/,
  /^(fc )?barcelona$/,
  /^atletico madrid$/,
  /^manchester (city|united)$/,
  /^liverpool$/,
  /^arsenal$/,
  /^chelsea$/,
  /^bayern (munchen|munich)$/,
  /^paris saint.?germain$/,
  /^psg$/,
  /^juventus$/,
  /^inter$/,
  /^(ac )?milan$/,
  /^inter miami$/,
  /^flamengo$/,
  /^palmeiras$/,
];

const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function esGrande(id: number, nombre: string): boolean {
  if (IDS.has(id)) return true;
  const n = normalizar(nombre);
  return NOMBRES.some((re) => re.test(n));
}
