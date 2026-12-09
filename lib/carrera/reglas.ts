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

export const EDAD_INICIAL = 16;
export const EDAD_RETIRO = 36;
export const VALORACION_INICIAL = 60;
export const VALORACION_MAX = 99;
/** Desde esta edad se ofrecen más clubes. */
export const EDAD_MAS_CLUBES = 18;

export type Azar = () => number;

export type ClubBase = { id: number; nombre: string; escudo: string | null; liga: string; fuerza: number };
export type Oferta = ClubBase & { anios: 1 | 2 | 3 };
export type Temporada = {
  edad: number;
  club: string;
  escudo: string | null;
  liga: string;
  goles: number;
  antes: number;
  despues: number;
  nota: string | null;
};

export type Carrera = {
  edad: number;
  valoracion: number;
  goles: number;
  maxima: number;
  clubes: number;
  historia: Temporada[];
  ofertas: Oferta[] | null;
  terminada: boolean;
};

/** Fuerza base por liga (slug de lib/site.ts). Lo que no figura vale 2. */
export const FUERZA_LIGA: Record<string, number> = {
  "primera-nacional": 1,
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

/** Cuánto crece (o baja) un jugador por edad, antes de ajustar. */
function cambioBase(edad: number): number {
  if (edad <= 19) return 3.3;
  if (edad <= 23) return 2.7;
  if (edad <= 27) return 1.4;
  if (edad <= 30) return 0.4;
  if (edad <= 33) return -1.0;
  return -2.0;
}

export type ResultadoTemporada = { goles: number; despues: number; nota: string | null };

/** Simula un año en un club. `anios` es lo que dura el contrato que firmaste. */
export function simularTemporada(
  edad: number,
  valoracion: number,
  club: ClubBase,
  anios: number,
  azar: Azar,
): ResultadoTemporada {
  const ideal = fuerzaIdeal(valoracion);
  const brecha = club.fuerza - ideal; // >0: el club es más fuerte que vos

  // Minutos: en un club que te queda grande jugás menos.
  let minutos = 1;
  if (brecha > 1.6) minutos = 0.3;
  else if (brecha > 0.8) minutos = 0.55;
  else if (brecha > 0.4) minutos = 0.85;
  const nota: string[] = [];
  if (minutos <= 0.55) nota.push("Jugó poco: el club le quedó grande");

  const lesion = azar() < 0.08;
  if (lesion) {
    minutos *= 0.5;
    nota.push("Se lesionó");
  }

  // Goles esperados: crecen con la valoración y con ser titular.
  const base = Math.max(0, (valoracion - 48) / 51) * 24; // 60 → 5,6 · 99 → 24
  const esperados = base * minutos * (1 + 0.04 * (club.fuerza - 3));
  const goles = poisson(esperados, azar);

  // Cambio de valoración.
  let cambio = cambioBase(edad);
  if (esperados > 0) cambio += limitar(((goles - esperados) / Math.max(3, esperados)) * 2.2, -1.8, 1.8);
  if (brecha >= -0.2 && brecha <= 0.8) cambio += 0.7; // el club ideal para crecer
  else if (brecha > 0.8) cambio -= 1.2; // banco
  else if (brecha < -0.8) cambio -= 1.0; // te quedaste corto de nivel
  cambio += (anios - 1) * 0.3; // la continuidad ayuda
  if (lesion) cambio -= 1.5;
  cambio += normal(azar) * 0.7;
  // Arriba cuesta cada vez más: la 99 no se regala.
  if (cambio > 0) cambio *= limitar((VALORACION_MAX + 1 - valoracion) / 22, 0.13, 1);

  const despues = limitar(Math.round(valoracion + cambio), 45, VALORACION_MAX);
  return { goles, despues, nota: nota.length ? nota.join(" · ") : null };
}

/**
 * Arma las ofertas. A los 16 son tres clubes flojos de la B; después, cuatro
 * (cinco desde los 18) alrededor de lo que te corresponde: algunos por debajo,
 * uno justo y uno o dos más grandes. Cada una trae su contrato de 1 a 3 años.
 */
export function armarOfertas(valoracion: number, edad: number, pool: ClubBase[], azar: Azar, evitarId: number | null = null): Oferta[] {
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
    const flojos = [...disponibles].sort((a, b) => a.fuerza - b.fuerza).slice(0, 12);
    const elegidos = barajar(flojos).slice(0, 3);
    // Los tres primeros contratos tienen años distintos para que se pueda elegir.
    return elegidos.map((c, i) => ({ ...c, anios: ((i % 3) + 1) as 1 | 2 | 3 }));
  }

  const cantidad = edad >= EDAD_MAS_CLUBES ? 5 : 4;
  const ideal = fuerzaIdeal(valoracion);
  const objetivos = [ideal - 0.9, ideal - 0.3, ideal + 0.2, ideal + 0.7, ideal + 1.3].slice(0, cantidad);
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

export function carreraNueva(pool: ClubBase[], azar: Azar): Carrera {
  return {
    edad: EDAD_INICIAL,
    valoracion: VALORACION_INICIAL,
    goles: 0,
    maxima: VALORACION_INICIAL,
    clubes: 0,
    historia: [],
    ofertas: armarOfertas(VALORACION_INICIAL, EDAD_INICIAL, pool, azar),
    terminada: false,
  };
}

/** Firma una oferta: se juegan los años del contrato (sin pasar del retiro) y salen las nuevas ofertas. */
export function firmar(c: Carrera, oferta: Oferta, pool: ClubBase[], azar: Azar): Carrera {
  if (c.terminada || !c.ofertas) return c;
  const sig: Carrera = { ...c, historia: [...c.historia], ofertas: null, clubes: c.clubes + 1 };
  for (let i = 0; i < oferta.anios && sig.edad < EDAD_RETIRO; i++) {
    const r = simularTemporada(sig.edad, sig.valoracion, oferta, oferta.anios, azar);
    sig.historia.push({
      edad: sig.edad,
      club: oferta.nombre,
      escudo: oferta.escudo,
      liga: oferta.liga,
      goles: r.goles,
      antes: sig.valoracion,
      despues: r.despues,
      nota: r.nota,
    });
    sig.goles += r.goles;
    sig.valoracion = r.despues;
    sig.maxima = Math.max(sig.maxima, r.despues);
    sig.edad += 1;
  }
  if (sig.edad >= EDAD_RETIRO) sig.terminada = true;
  else sig.ofertas = armarOfertas(sig.valoracion, sig.edad, pool, azar, oferta.id);
  return sig;
}

/** Puntos del ranking: goles + 5 por cada punto de valoración máxima sobre 60. */
export const puntosCarrera = (c: Pick<Carrera, "goles" | "maxima">): number => c.goles + 5 * (c.maxima - VALORACION_INICIAL);

/** Un apodo según cómo terminó, para el resumen. */
export function titulo(c: Pick<Carrera, "goles" | "maxima">): string {
  if (c.maxima >= 95) return "Leyenda del fútbol";
  if (c.maxima >= 90) return "Crack mundial";
  if (c.maxima >= 85) return "Estrella";
  if (c.maxima >= 78) return "Titular de primer nivel";
  if (c.maxima >= 70) return "Jugador de carrera larga";
  return "Un recorrido de barrio";
}
