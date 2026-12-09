/**
 * Una vuelta de una tarea de sincronización. La usan el cron (/api/cron) y el
 * panel de administración.
 */
import { eq } from "drizzle-orm";
import { BudgetExhausted } from "@/lib/api/budget";
import { db } from "@/lib/db";
import { competitions } from "@/lib/db/schema";
import type { Tarea } from "@/lib/planificador";
import {
  competicionMasVieja,
  completarLogos,
  detalleEnVivo,
  diaUtc,
  discoverCompetitions,
  runTask,
  syncLive,
  syncEventos,
  syncHistorico,
  syncMatchesForDate,
  syncMatchesPorLiga,
  syncStandings,
  syncTemporada,
  syncPlanteles,
  syncFormaciones,
  temporadaPorDefecto,
} from "@/lib/sync";


export async function correr(tarea: Tarea, grande: boolean) {
  const hoy = diaUtc(0);

  switch (tarea) {
    case "discover":
      return runTask("discover", (c) => discoverCompetitions(c));
    case "matches":
      if (!grande) return runTask("matches", (c) => syncMatchesForDate(hoy, c));
      // Hoy y mañana (en UTC, los partidos de la noche argentina caen al día
      // siguiente). En las primeras horas del día, también ayer, para cerrar
      // los resultados de los partidos que terminaron pasada la medianoche.
      return runTask("matches", async (c) => {
        const dias = [diaUtc(0), diaUtc(1)];
        if (new Date().getUTCHours() < 6) dias.push(diaUtc(-1));
        const res = [];
        for (const d of dias) res.push(await syncMatchesPorLiga(d, c));
        return res;
      });
    case "live":
      return runTask("live", async (c) => {
        const ligas = await syncLive(c, grande ? 20 : 6);
        // Con un plan grande, también goles, tarjetas y estadísticas de cada partido en juego.
        const detalle = grande ? await detalleEnVivo(c) : null;
        return { ...ligas, detalle };
      });
    case "historico":
      return runTask("historico", (c) =>
        syncHistorico(c, grande ? { atras: 120, adelante: 45, porCorrida: 2, porLiga: true } : {}),
      );
    case "eventos":
      return runTask("eventos", (c) => syncEventos(c, grande ? 15 : 4));
    case "formaciones":
      return runTask("formaciones", (c) => syncFormaciones(c));
    case "planteles":
      return runTask("planteles", (c) => syncPlanteles(c));
    case "temporada":
      return runTask("temporada", (c) => syncTemporada(c));
    case "standings": {
      const primera = await competicionMasVieja();
      if (!primera) return { ok: true as const, resultado: "no hay competiciones cargadas", requests: 0 };
      return runTask("standings", async (c) => {
        // De paso, los logos que falten (no gasta nada si ya están todos).
        const logos = await completarLogos(c).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }));
        // Normalmente una tabla por vuelta. Mientras haya competiciones que
        // nunca se intentaron o con tablas de más de 12 horas, hasta 8 por vuelta.
        const tablas = [];
        let comp: typeof primera | undefined = primera;
        for (let i = 0; comp && i < 8; i++) {
          tablas.push(await unaTabla(comp, c));
          comp = await competicionMasVieja();
          // Sigue con la próxima si nunca se intentó o si su tabla tiene más de 12 horas.
          const vieja = comp?.standingsSyncedAt && Date.now() - new Date(comp.standingsSyncedAt).getTime() > 12 * 60 * 60 * 1000;
          if (!comp || (comp.standingsSyncedAt !== null && !vieja)) break;
        }
        return { tablas, logos };
      });
    }
  }
}

/**
 * La tabla de una competición. Si la API responde con error (copas sin tabla,
 * por ejemplo), igual se marca el intento: si no, esa competición queda
 * primera para siempre y ninguna otra tabla se actualiza.
 */
async function unaTabla(
  comp: { id: number; season: number | null; name: string; slug: string },
  c: Parameters<typeof syncStandings>[2],
) {
  try {
    if (comp.season !== null) return { competicion: comp.name, tabla: await syncStandings(comp.id, comp.season, c) };
    // Sin temporada guardada: la que corresponde por fecha y, si viene vacía, la anterior.
    const season = temporadaPorDefecto(comp.slug);
    let tabla = await syncStandings(comp.id, season, c);
    if (tabla.filas === 0) tabla = await syncStandings(comp.id, season - 1, c);
    return { competicion: comp.name, tabla };
  } catch (e) {
    if (e instanceof BudgetExhausted) throw e;
    await db.update(competitions).set({ standingsSyncedAt: new Date() }).where(eq(competitions.id, comp.id));
    return { competicion: comp.name, sinTabla: e instanceof Error ? e.message.slice(0, 200) : String(e) };
  }
}
