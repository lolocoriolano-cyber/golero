/**
 * Escudos de los campeones que no son equipos de Golero: se buscan por nombre
 * en la API (/teams?name=…) y se guardan en champion_crests. Corre en cada
 * vuelta del cron con un tope de búsquedas; cada nombre se busca una sola vez.
 */
import { inArray, isNotNull } from "drizzle-orm";
import { apiGet } from "@/lib/api/client";
import { db } from "@/lib/db";
import { championCrests, teamWikidata } from "@/lib/db/schema";
import { listasDeCampeones } from "@/lib/campeones";

export const claveDe = (e: { q?: string; c: string }) => (e.q ? e.q : `n:${e.c}`).slice(0, 140);

const normal = (s?: string | null) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\b(fc|cf|ca|club|atletico|de|sc|ac|afc)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

type EquipoApi = { id?: number; name?: string; logo?: string; type?: string };

export async function completarEscudosCampeones(cantidad = 8) {
  const listas = listasDeCampeones();
  // Campeones sin equipo en Golero, de los que más títulos tienen a los que menos.
  const cuenta = new Map<string, { nombre: string; seleccion: boolean; n: number }>();
  for (const l of Object.values(listas)) {
    for (const e of l.ediciones) {
      const k = claveDe(e);
      const x = cuenta.get(k) ?? { nombre: e.c, seleccion: Boolean(e.p), n: 0 };
      x.n++;
      cuenta.set(k, x);
    }
  }
  const vinculados = new Set(
    (await db.select({ qid: teamWikidata.qid }).from(teamWikidata).where(isNotNull(teamWikidata.qid))).map((f) => f.qid as string),
  );
  const pendientes = [...cuenta.entries()].filter(([k]) => !vinculados.has(k)).sort((a, b) => b[1].n - a[1].n);
  const claves = pendientes.map(([k]) => k);
  const hechos = new Set<string>();
  for (let i = 0; i < claves.length; i += 500) {
    const f = await db.select({ clave: championCrests.clave }).from(championCrests).where(inArray(championCrests.clave, claves.slice(i, i + 500)));
    f.forEach((x) => hechos.add(x.clave));
  }
  const tanda = pendientes.filter(([k]) => !hechos.has(k)).slice(0, cantidad);
  const resultado: Array<{ nombre: string; encontrado: boolean }> = [];
  for (const [clave, { nombre, seleccion }] of tanda) {
    let elegido: EquipoApi | undefined;
    try {
      const r = (await apiGet("teams", { name: nombre, limit: 20 })) as { data?: EquipoApi[] } | EquipoApi[];
      const lista = Array.isArray(r) ? r : (r.data ?? []);
      const buscado = normal(nombre);
      elegido = lista.find((t) => normal(t.name) === buscado && (!seleccion || t.type === "national") && !/women|femen|u\d{2}/i.test(t.name ?? ""));
    } catch (e) {
      console.error("[escudos]", e instanceof Error ? e.message : e);
      break; // sin presupuesto o la API caída: se sigue en la próxima vuelta
    }
    const fila = { clave, nombre: nombre.slice(0, 160), logo: elegido?.logo?.slice(0, 400) ?? null, teamId: elegido?.id ?? null, checkedAt: new Date() };
    await db.insert(championCrests).values(fila).onDuplicateKeyUpdate({ set: fila });
    resultado.push({ nombre, encontrado: Boolean(elegido?.logo) });
  }
  return resultado;
}

/** Escudos guardados para estas claves. */
export async function escudosGuardados(claves: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (claves.length === 0) return m;
  try {
    for (let i = 0; i < claves.length; i += 500) {
      const f = await db
        .select({ clave: championCrests.clave, logo: championCrests.logo })
        .from(championCrests)
        .where(inArray(championCrests.clave, claves.slice(i, i + 500)));
      for (const x of f) if (x.logo) m.set(x.clave, x.logo);
    }
  } catch {
    /* sin tabla todavía */
  }
  return m;
}
