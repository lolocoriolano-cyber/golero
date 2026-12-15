/**
 * Campeones nuevos, sin esperar a que se actualice la lista de Wikipedia:
 * cuando termina una final (la única o la de vuelta) de una competición con
 * lista de campeones, el ganador se suma solo a esa lista. Así aparece en
 * «Campeones» de la liga y en los títulos del club el mismo día.
 *
 * Solo se suma si la lista todavía no tiene esa edición, y nunca se inventa:
 * el ganador sale del resultado guardado (goles y, si hubo, penales).
 */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { diaArgentina } from "@/lib/visitas";
import { PARTIDOS_INVERTIDOS, darVueltaPenales } from "@/lib/correcciones";
import { sumarEdicion, campeonesDe } from "./index";
import type { Edicion } from "./tipos";

type Fila = {
  id: number;
  slug: string;
  season: number | null;
  round: string | null;
  status: string;
  kickoffAt: Date | string;
  homeId: number;
  awayId: number;
  homeGoals: number | null;
  awayGoals: number | null;
  penalties: string | null;
  homeName: string;
  awayName: string;
  homeQid: string | null;
  awayQid: string | null;
  grupos: number;
};

const CADA_MS = 10 * 60 * 1000;

/** Campeones detectados en la última pasada (los usa también Instagram). */
export type CampeonDetectado = { slug: string; titulo: string; equipoId: number; equipo: string; terminado: Date };
let detectados: CampeonDetectado[] = [];
let ultima = 0;
let enCurso: Promise<void> | null = null;

/** «Clausura - Final» → { fase: "Clausura" }; «Final» → { fase: null }; lo que no es final → null. */
function faseDeFinal(round: string | null): { fase: string | null } | null {
  if (!round) return null;
  const partes = round.split(" - ").map((p) => p.trim());
  if (!/^final$/i.test(partes[partes.length - 1] ?? "")) return null;
  if (partes.some((p) => /semi|quarter|cuartos|octavos|1\/\d/i.test(p))) return null;
  const fase = partes.slice(0, -1).find((p) => /apertura|clausura|torneo|inicial/i.test(p) && !/^\d+$/.test(p));
  return { fase: fase ?? null };
}

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function tituloDe(slug: string, fase: string | null, anio: number, conTabla: boolean): string | null {
  const ediciones = campeonesDe(slug)?.ediciones ?? [];
  // Torneos cortos (Apertura, Clausura): solo si la lista ya los cuenta como títulos.
  if (fase) return ediciones.some((e) => sinTildes(e.t).startsWith(sinTildes(fase))) ? `${fase} ${anio}` : null;
  // Una «final» en una liga de una sola tabla puede ser una liguilla o un repechaje,
  // no el título. Las copas con fase de grupos (muchas tablas) sí cuentan.
  if (conTabla) return null;
  const ultimaT = campeonesDe(slug)?.ediciones[0]?.t ?? "";
  if (/^\d{4}$/.test(ultimaT)) return String(anio);
  if (/^\d{4}-\d{2}$/.test(ultimaT)) return `${anio - 1}-${String(anio % 100).padStart(2, "0")}`;
  return null; // formato desconocido: mejor no adivinar
}

function yaEsta(slug: string, titulo: string, fase: string | null, anio: number): boolean {
  const lista = campeonesDe(slug);
  if (!lista) return false;
  return lista.ediciones.some((e) => {
    if (sinTildes(e.t) === sinTildes(titulo)) return true;
    if (e.a !== anio) return false;
    return fase ? sinTildes(e.t).includes(sinTildes(fase)) : true;
  });
}

function penales(texto: string | null): [number, number] | null {
  const m = texto ? /(\d+)\s*[-:]\s*(\d+)/.exec(texto) : null;
  return m ? [Number(m[1]), Number(m[2])] : null;
}

async function cargar() {
  const nuevos: CampeonDetectado[] = [];
  const res = await db.execute(sql`
    SELECT m.id, c.slug, m.season, m.round, m.status, m.kickoff_at AS kickoffAt,
           m.home_team_id AS homeId, m.away_team_id AS awayId,
           m.home_goals AS homeGoals, m.away_goals AS awayGoals, m.penalties,
           th.name AS homeName, ta.name AS awayName, wh.qid AS homeQid, wa.qid AS awayQid,
           (SELECT COUNT(DISTINCT s.group_name) FROM standings s WHERE s.competition_id = m.competition_id AND s.season = m.season) AS grupos
    FROM matches m
      JOIN competitions c ON c.id = m.competition_id
      JOIN teams th ON th.id = m.home_team_id
      JOIN teams ta ON ta.id = m.away_team_id
      LEFT JOIN team_wikidata wh ON wh.team_id = m.home_team_id
      LEFT JOIN team_wikidata wa ON wa.team_id = m.away_team_id
    WHERE m.kickoff_at >= NOW() - INTERVAL 200 DAY AND m.round LIKE '%Final'
    ORDER BY m.kickoff_at ASC`);
  const filas = ((res as unknown as Array<Fila[]>)[0] ?? []).filter((f) => campeonesDe(f.slug));

  // Una final puede ser ida y vuelta: se agrupan por competición, temporada y fase.
  const finales = new Map<string, { slug: string; fase: string | null; partidos: Fila[] }>();
  for (const f of filas) {
    const r = faseDeFinal(f.round);
    if (!r) continue;
    const clave = `${f.slug}|${f.season ?? ""}|${r.fase ?? ""}`;
    const g = finales.get(clave) ?? { slug: f.slug, fase: r.fase, partidos: [] };
    g.partidos.push(f);
    finales.set(clave, g);
  }

  for (const { slug, fase, partidos } of finales.values()) {
    if (!partidos.every((p) => p.status === "finished" && p.homeGoals !== null && p.awayGoals !== null)) continue;
    const ultimo = partidos[partidos.length - 1];
    // Equipo A = local del último partido.
    const a = { id: ultimo.homeId, name: ultimo.homeName, qid: ultimo.homeQid };
    const b = { id: ultimo.awayId, name: ultimo.awayName, qid: ultimo.awayQid };
    let golesA = 0;
    let golesB = 0;
    for (const p of partidos) {
      if (p.homeId === a.id) {
        golesA += p.homeGoals!;
        golesB += p.awayGoals!;
      } else {
        golesA += p.awayGoals!;
        golesB += p.homeGoals!;
      }
    }
    let ganador: typeof a | null = null;
    if (golesA !== golesB) ganador = golesA > golesB ? a : b;
    else {
      // Partido con local y visitante invertidos por la API, si la base todavía tiene el dato viejo.
      const texto = PARTIDOS_INVERTIDOS.has(Number(ultimo.id)) && ultimo.penalties?.replace(/\s/g, "") === "2-4" ? darVueltaPenales(ultimo.penalties) : ultimo.penalties;
      const pen = penales(texto);
      if (pen && pen[0] !== pen[1]) ganador = pen[0] > pen[1] ? a : b;
    }
    if (!ganador) continue;

    const anio = Number(diaArgentina(new Date(ultimo.kickoffAt)).slice(0, 4));
    const titulo = tituloDe(slug, fase, anio, Number(ultimo.grupos) >= 1 && Number(ultimo.grupos) <= 2);
    if (!titulo) continue;
    nuevos.push({ slug, titulo, equipoId: ganador.id, equipo: ganador.name, terminado: new Date(ultimo.kickoffAt) });
    if (yaEsta(slug, titulo, fase, anio)) continue;
    const edicion: Edicion = { t: titulo, a: anio, c: ganador.name };
    if (ganador.qid) edicion.q = ganador.qid;
    sumarEdicion(slug, edicion);
  }
  detectados = nuevos;
}

/** Suma los campeones nuevos a las listas. Se recalcula, como mucho, cada 10 minutos. */
export async function actualizarCampeonesRecientes(): Promise<void> {
  if (Date.now() - ultima < CADA_MS) return;
  if (!enCurso) {
    enCurso = cargar()
      .catch((e) => console.error("[campeones:recientes]", e instanceof Error ? e.message : e))
      .finally(() => {
        ultima = Date.now();
        enCurso = null;
      });
  }
  await enCurso;
}

/** Finales terminadas en las últimas `horas` que definieron un campeón. */
export async function campeonesRecientes(horas: number): Promise<CampeonDetectado[]> {
  await actualizarCampeonesRecientes();
  const desde = Date.now() - horas * 3600_000;
  return detectados.filter((d) => d.terminado.getTime() >= desde);
}
