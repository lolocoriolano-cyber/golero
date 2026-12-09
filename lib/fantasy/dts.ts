/**
 * Directores técnicos para el Fantasy. Lista de Golero: el país es el de su
 * nacionalidad y la liga, con la que más se lo asocia. La valoración es una
 * estimación de Golero (no un dato oficial).
 */
export type DT = { id: string; nombre: string; pais: string; liga: string; media: number };

export const DTS: DT[] = [
  { id: "guardiola", nombre: "Pep Guardiola", pais: "España", liga: "premier-league", media: 96 },
  { id: "ancelotti", nombre: "Carlo Ancelotti", pais: "Italia", liga: "laliga", media: 95 },
  { id: "luis-enrique", nombre: "Luis Enrique", pais: "España", liga: "ligue-1", media: 93 },
  { id: "simeone", nombre: "Diego Simeone", pais: "Argentina", liga: "laliga", media: 92 },
  { id: "klopp", nombre: "Jürgen Klopp", pais: "Alemania", liga: "premier-league", media: 92 },
  { id: "scaloni", nombre: "Lionel Scaloni", pais: "Argentina", liga: "", media: 91 },
  { id: "conte", nombre: "Antonio Conte", pais: "Italia", liga: "serie-a", media: 90 },
  { id: "flick", nombre: "Hansi Flick", pais: "Alemania", liga: "laliga", media: 90 },
  { id: "tuchel", nombre: "Thomas Tuchel", pais: "Alemania", liga: "premier-league", media: 90 },
  { id: "arteta", nombre: "Mikel Arteta", pais: "España", liga: "premier-league", media: 89 },
  { id: "slot", nombre: "Arne Slot", pais: "Países Bajos", liga: "premier-league", media: 88 },
  { id: "emery", nombre: "Unai Emery", pais: "España", liga: "premier-league", media: 88 },
  { id: "inzaghi", nombre: "Simone Inzaghi", pais: "Italia", liga: "serie-a", media: 88 },
  { id: "allegri", nombre: "Massimiliano Allegri", pais: "Italia", liga: "serie-a", media: 88 },
  { id: "nagelsmann", nombre: "Julian Nagelsmann", pais: "Alemania", liga: "bundesliga", media: 88 },
  { id: "deschamps", nombre: "Didier Deschamps", pais: "Francia", liga: "ligue-1", media: 88 },
  { id: "mourinho", nombre: "José Mourinho", pais: "Portugal", liga: "", media: 88 },
  { id: "bielsa", nombre: "Marcelo Bielsa", pais: "Argentina", liga: "", media: 88 },
  { id: "abel-ferreira", nombre: "Abel Ferreira", pais: "Portugal", liga: "brasileirao", media: 87 },
  { id: "xabi-alonso", nombre: "Xabi Alonso", pais: "España", liga: "laliga", media: 86 },
  { id: "gallardo", nombre: "Marcelo Gallardo", pais: "Argentina", liga: "liga-profesional-argentina", media: 86 },
  { id: "kompany", nombre: "Vincent Kompany", pais: "Bélgica", liga: "bundesliga", media: 85 },
  { id: "lorenzo", nombre: "Néstor Lorenzo", pais: "Argentina", liga: "liga-colombiana", media: 82 },
  { id: "tite", nombre: "Tite", pais: "Brasil", liga: "brasileirao", media: 82 },
  { id: "gareca", nombre: "Ricardo Gareca", pais: "Argentina", liga: "liga-chilena", media: 80 },
  { id: "demichelis", nombre: "Martín Demichelis", pais: "Argentina", liga: "liga-profesional-argentina", media: 78 },
  { id: "vojvoda", nombre: "Juan Pablo Vojvoda", pais: "Argentina", liga: "brasileirao", media: 78 },
  { id: "alonso-d", nombre: "Diego Alonso", pais: "Uruguay", liga: "liga-uruguaya", media: 72 },
];
export const dtPorId = (id: string): DT | undefined => DTS.find((d) => d.id === id);
