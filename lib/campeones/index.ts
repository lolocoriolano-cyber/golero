/**
 * Campeones de cada competición y títulos de cada club. Los datos salen de
 * lib/campeones/datos.json (lo arma scripts/campeones.ts desde Wikidata y las
 * listas manuales de Wikipedia); acá solo se leen y se vinculan con los
 * equipos de Golero.
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { teams, teamWikidata } from "@/lib/db/schema";
import { competitions as semilla } from "@/lib/site";
import datos from "./datos.json";
import type { Edicion, ListaCampeones } from "./tipos";
import { claveDe, escudosGuardados } from "./escudos";

const LISTAS = (datos as { generado: string; competiciones: Record<string, ListaCampeones> }).competiciones;
export const CAMPEONES_GENERADO = (datos as { generado: string }).generado;

/**
 * Suma un campeón que todavía no está en la lista (ver recientes.ts). Queda
 * primero entre los de su año, así la lista sigue de más nuevo a más viejo.
 */
export function sumarEdicion(slug: string, e: Edicion): void {
  const lista = LISTAS[slug];
  if (!lista) return;
  const i = lista.ediciones.findIndex((x) => x.a <= e.a);
  lista.ediciones.splice(i === -1 ? lista.ediciones.length : i, 0, e);
}

export function campeonesDe(slug: string): ListaCampeones | undefined {
  const l = LISTAS[slug];
  return l && l.ediciones.length > 0 ? l : undefined;
}

export type EdicionVinculada = Edicion & { teamId?: number; logo?: string | null };

/**
 * Le pone a cada campeón el id de su equipo en Golero, si lo tenemos: clubes
 * por su id de Wikidata; selecciones por el nombre del país.
 */
export async function vincularEquipos(ediciones: Edicion[]): Promise<EdicionVinculada[]> {
  try {
    const qids = [...new Set(ediciones.map((e) => e.q).filter((q): q is string => Boolean(q)))];
    const porQid = new Map<string, { id: number; name: string; logo: string | null }>();
    if (qids.length > 0) {
      const filas = await db
        .select({ teamId: teamWikidata.teamId, qid: teamWikidata.qid, name: teams.name, logo: teams.logoUrl })
        .from(teamWikidata)
        .innerJoin(teams, eq(teams.id, teamWikidata.teamId))
        .where(inArray(teamWikidata.qid, qids));
      for (const f of filas) if (f.qid) porQid.set(f.qid, { id: f.teamId, name: f.name, logo: f.logo });
    }
    const paises = [...new Set(ediciones.map((e) => e.p).filter((p): p is string => Boolean(p)))];
    const porPais = new Map<string, { id: number; logo: string | null }>();
    if (paises.length > 0) {
      const filas = await db
        .select({ id: teams.id, name: teams.name, logo: teams.logoUrl })
        .from(teams)
        .where(and(eq(teams.kind, "national"), inArray(teams.name, paises)));
      for (const f of filas) porPais.set(f.name, { id: f.id, logo: f.logo });
    }
    // Si el club está en Golero, se muestra con el mismo nombre que en el resto del sitio.
    const vinculadas: EdicionVinculada[] = ediciones.map((e) => {
      const club = e.q ? porQid.get(e.q) : undefined;
      if (club) return { ...e, c: club.name, teamId: club.id, logo: club.logo };
      const sel = e.p ? porPais.get(e.p) : undefined;
      return sel ? { ...e, teamId: sel.id, logo: sel.logo } : e;
    });
    // Los que no están en Golero: el escudo que se buscó en la API (champion_crests).
    const faltan = vinculadas.filter((e) => !e.logo);
    const guardados = await escudosGuardados([...new Set(faltan.map(claveDe))]);
    return vinculadas.map((e) => (e.logo ? e : { ...e, logo: guardados.get(claveDe(e)) ?? null }));
  } catch (err) {
    console.error("[campeones:vincular]", err instanceof Error ? err.message : err);
    return ediciones;
  }
}

export type TitulosDeCompeticion = {
  slug: string;
  nombre: string;
  /** Tiene página en Golero (/ligas/slug). Las supercopas y copas viejas, no. */
  conPagina: boolean;
  ediciones: Edicion[];
  fuente: ListaCampeones["fuente"];
  url: string;
};

/**
 * Títulos de un equipo, por competición, contados desde las listas de
 * campeones (así la página del club y la de la liga nunca se contradicen).
 * Se buscan por su id de Wikidata o, si es una selección, por el país.
 */
export function titulosDe(equipo: { qid?: string | null; pais?: string | null }): TitulosDeCompeticion[] {
  const salida: TitulosDeCompeticion[] = [];
  const conPagina = new Map(semilla.map((c) => [c.slug, c.name]));
  for (const [slug, lista] of Object.entries(LISTAS)) {
    const nombre = conPagina.get(slug) ?? lista.nombre;
    if (!nombre) continue;
    const suyas = lista.ediciones.filter((e) => (equipo.qid && e.q === equipo.qid) || (equipo.pais && e.p === equipo.pais));
    if (suyas.length > 0) salida.push({ slug, nombre: lista.nombre && !conPagina.has(slug) ? lista.nombre : nombre, conPagina: conPagina.has(slug), ediciones: suyas, fuente: lista.fuente, url: lista.url });
  }
  return salida.sort((a, b) => b.ediciones.length - a.ediciones.length);
}

/** Todas las listas, para calcular títulos de jugadores. */
export function listasDeCampeones(): Record<string, ListaCampeones> {
  return LISTAS;
}

/** Nombre para mostrar de cualquier competición con lista de campeones. */
export function nombreDeCompeticion(slug: string): string {
  return semilla.find((c) => c.slug === slug)?.name ?? LISTAS[slug]?.nombre ?? slug;
}

import logosCopas from "./logos.json";
/**
 * Logo o foto del trofeo de cada copa: el guardado en /public/logos/copas, el
 * propio de lib/site.ts o, si no hay, el que trae la API (`deLaBase`).
 */
export function logoDeCompeticion(slug: string, deLaBase?: Map<string, string | null>): string | null {
  return (logosCopas as Record<string, string>)[slug] ?? semilla.find((c) => c.slug === slug)?.logo ?? deLaBase?.get(slug) ?? null;
}
