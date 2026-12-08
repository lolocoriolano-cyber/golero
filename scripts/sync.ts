/**
 * Sincronizador por línea de comandos, para desarrollo.
 * En producción corre la ruta /api/cron, que usa el mismo planificador.
 *
 *   npx tsx scripts/sync.ts --task=auto
 */
import { remaining } from "@/lib/api/budget";
import { elegirTarea, TAREAS, type Tarea } from "@/lib/planificador";
import {
  competicionMasVieja,
  discoverCompetitions,
  runTask,
  syncLive,
  syncEventos,
  syncTemporada,
  syncPlanteles,
  syncFormaciones,
  syncHistorico,
  syncMatchesForDate,
  syncStandings,
} from "@/lib/sync";

async function correr(tarea: Tarea) {
  const hoy = new Date().toISOString().slice(0, 10);

  switch (tarea) {
    case "discover":
      return runTask("discover", (c) => discoverCompetitions(c));
    case "matches":
      return runTask("matches", (c) => syncMatchesForDate(hoy, c));
    case "live":
      return runTask("live", (c) => syncLive(c));
    case "historico":
      return runTask("historico", (c) => syncHistorico(c));
    case "formaciones":
      return runTask("formaciones", (c) => syncFormaciones(c));
    case "planteles":
      return runTask("planteles", (c) => syncPlanteles(c));
    case "temporada":
      return runTask("temporada", (c) => syncTemporada(c));
    case "eventos":
      return runTask("eventos", (c) => syncEventos(c));
    case "standings": {
      const comp = await competicionMasVieja();
      if (!comp) return { ok: true as const, resultado: "no hay competiciones cargadas", requests: 0 };
      const season = comp.season ?? new Date().getUTCFullYear();
      return runTask("standings", (c) => syncStandings(comp.id, season, c));
    }
  }
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith("--task="));
  const pedida = arg?.split("=")[1] ?? "auto";

  if (pedida !== "auto" && !TAREAS.includes(pedida as Tarea)) {
    console.error(`tarea desconocida: ${pedida}. Opciones: ${TAREAS.join(", ")}, auto`);
    process.exitCode = 1;
    return;
  }

  const tarea = pedida === "auto" ? await elegirTarea() : (pedida as Tarea);
  if (!tarea) {
    console.log(`nada atrasado; quedan ${await remaining()} consultas hoy`);
    return;
  }

  console.log(`tarea: ${tarea}`);
  const r = await correr(tarea);
  console.log(JSON.stringify(r, null, 2));
  console.log(`quedan ${await remaining()} consultas hoy`);
  if (!r.ok && !("agotado" in r && r.agotado)) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { pool } = await import("@/lib/db");
    await pool.end();
  });
