/**
 * Los clubes de la carrera de un jugador vienen de las transferencias con
 * nombres cortos («Man City», «PSG», «Barça U19», «Cúcuta Dep.»). Acá se
 * buscan entre los equipos de Golero para mostrar su escudo y su nombre
 * completo, y se separa si era el equipo juvenil o la reserva.
 */
import { like, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { teams } from "@/lib/db/schema";

export type ClubResuelto = { id: number; nombre: string; logo: string | null };
export type NombreLimpio = { base: string; categoria: "Juveniles" | "Reserva" | null };

const VACIAS = new Set(["fc", "cf", "ca", "club", "sc", "ac", "afc", "de", "del", "la", "el", "the", "cd", "sd", "ud", "fk", "sk", "if", "bk", "ssc", "as", "rc", "real"]);
const ALIAS: Record<string, string> = {
  barca: "barcelona",
  psg: "paris saint germain",
  "man city": "manchester city",
  "man utd": "manchester united",
  "man united": "manchester united",
  cabj: "boca juniors",
  carp: "river plate",
  spurs: "tottenham hotspur",
  inter: "internazionale",
  atleti: "atletico madrid",
  "bay leverkusen": "bayer leverkusen",
  gladbach: "borussia monchengladbach",
};

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9. ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** «Barça U19» → { base: «Barça», categoria: Juveniles }; «Boca Juniors II» → Reserva. */
export function limpiarNombre(nombre: string): NombreLimpio {
  let base = nombre.trim();
  let categoria: NombreLimpio["categoria"] = null;
  for (let i = 0; i < 3; i++) {
    const antes = base;
    if (/\s+(U-?\d{2}|Sub-?\d{2}|Youth|Yth\.?|JV|Juveniles?|Academy|Jgd\.?|Jugend)$/i.test(base)) categoria = "Juveniles";
    else if (/\s+(II|III|B|C|Reserves?|Reserva|Atl[eè]tic|Castilla|Amateure)$/i.test(base)) categoria = categoria ?? "Reserva";
    base = base.replace(/\s+(U-?\d{2}|Sub-?\d{2}|Youth|Yth\.?|JV|Juveniles?|Academy|Jgd\.?|Jugend|II|III|B|C|Reserves?|Reserva|Atl[eè]tic|Amateure)$/i, "").trim();
    if (base === antes) break;
  }
  return { base, categoria };
}

function palabras(s: string): string[] {
  let n = normal(s).replace(/\./g, "");
  n = ALIAS[n] ?? n;
  return n.split(" ").filter((p) => p && !VACIAS.has(p));
}

/** ¿El nombre corto describe a este equipo? Todas sus palabras empiezan alguna del equipo, o es su sigla. */
function coincide(corto: string, largo: string): number {
  const a = palabras(corto);
  const b = palabras(largo);
  if (a.length === 0 || b.length === 0) return 0;
  const sigla = b.map((p) => p[0]).join("");
  if (a.length === 1 && a[0].length >= 2 && a[0].length <= 4 && sigla === a[0]) return 0.8;
  if (!a.every((p) => b.some((q) => q.startsWith(p) || p.startsWith(q)))) return 0;
  // Preferir el equipo sin palabras de más («Boca Juniors» antes que «Boca Juniors de Cali»).
  return a.length / b.length;
}

/** Equipos de Golero para estos nombres de clubes (los que se encuentran con seguridad). */
export async function resolverClubes(nombres: string[]): Promise<Map<string, ClubResuelto>> {
  const out = new Map<string, ClubResuelto>();
  const unicos = [...new Set(nombres.filter(Boolean))];
  if (unicos.length === 0) return out;
  // Candidatos: equipos cuyo nombre contiene la palabra más larga de cada nombre.
  const claves = new Set<string>();
  for (const n of unicos) {
    const ps = palabras(limpiarNombre(n).base).sort((x, y) => y.length - x.length);
    if (ps[0]) claves.add(ps[0].slice(0, 6));
  }
  let candidatos: Array<{ id: number; name: string; logo: string | null; kind: string | null }> = [];
  try {
    candidatos = await db
      .select({ id: teams.id, name: teams.name, logo: teams.logoUrl, kind: teams.kind })
      .from(teams)
      .where(or(...[...claves].map((k) => like(teams.name, `%${k}%`))))
      .limit(400);
  } catch {
    return out;
  }
  for (const n of unicos) {
    const { base } = limpiarNombre(n);
    let mejor: { c: (typeof candidatos)[number]; p: number } | undefined;
    let empate = false;
    for (const c of candidatos) {
      if (/women|femen|u\d{2}|\bii\b|reserv/i.test(c.name)) continue;
      const p = coincide(base, c.name) + (c.logo ? 0.01 : 0);
      if (p <= 0) continue;
      if (!mejor || p > mejor.p + 0.001) {
        mejor = { c, p };
        empate = false;
      } else if (Math.abs(p - mejor.p) <= 0.001 && c.id !== mejor.c.id) empate = true;
    }
    if (mejor && !empate && mejor.p >= 0.34) out.set(n, { id: mejor.c.id, nombre: mejor.c.name, logo: mejor.c.logo });
  }
  return out;
}

export { coincide as parecido };
