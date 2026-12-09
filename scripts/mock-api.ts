/**
 * Servidor de prueba que imita la forma de las respuestas de Highlightly.
 * Solo para desarrollo: los datos son inventados a propósito y los equipos
 * se llaman "Prueba ..." para que nunca se confundan con datos reales.
 *
 *   npx tsx scripts/mock-api.ts 4010
 */
import { createServer } from "node:http";
import { competitions as semilla } from "../lib/site";

const puerto = Number(process.argv[2] ?? 4010);

// Usa los ids reales de la semilla para que el filtro de competiciones
// seguidas funcione igual que en producción.
const ligas = semilla.map((c, i) => ({
  id: c.apiId ?? 9000 + i,
  name: c.apiQuery ?? c.name,
  logo: `https://ejemplo.invalid/liga-${i}.png`,
  season: 2026,
  country: { name: c.pais ?? c.area, code: "XX", logo: null },
}));

const equipo = (n: number) => ({
  id: 7000 + n,
  name: `Prueba FC ${String.fromCharCode(65 + (n % 26))}${n}`,
  logo: `https://ejemplo.invalid/equipo-${n}.png`,
  type: "club",
});

function partidosDe(liga: (typeof ligas)[number], fecha: string, cuantos: number, desde: number) {
  // Arranca una hora antes de ahora, así algunos quedan en curso y se puede
  // probar la tarea del vivo.
  const hoy = new Date().toISOString().slice(0, 10);
  const base = fecha === hoy ? Date.now() - 60 * 60 * 1000 : new Date(`${fecha}T12:00:00.000Z`).getTime();
  return Array.from({ length: cuantos }, (_, k) => {
    const n = desde + k;
    const vivo = n % 5 === 0;
    const fin = n % 5 === 1;
    return {
      id: liga.id * 1000 + n,
      round: "Fecha 12",
      date: new Date(base + n * 15 * 60 * 1000).toISOString(),
      country: liga.country,
      homeTeam: equipo(n * 2),
      awayTeam: equipo(n * 2 + 1),
      league: { id: liga.id, season: 2026, name: liga.name, logo: liga.logo },
      state: {
        description: vivo ? "Second half" : fin ? "Finished" : "Not started",
        clock: vivo ? 67 : null,
        score: { current: vivo ? "1 - 0" : fin ? "2 - 2" : null, penalties: null },
      },
    };
  });
}

const servidor = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${puerto}`);
  const q = url.searchParams;
  const responder = (cuerpo: unknown, estado = 200) => {
    res.writeHead(estado, { "content-type": "application/json" });
    res.end(JSON.stringify(cuerpo));
  };

  if (!req.headers["x-rapidapi-key"]) return responder({ error: "falta la clave" }, 401);

  if (url.pathname.endsWith("/leagues")) {
    const nombre = (q.get("leagueName") ?? "").toLowerCase();
    const pais = (q.get("countryName") ?? "").toLowerCase();
    const offset = Number(q.get("offset") ?? 0);
    const encontradas = ligas
      .filter((l) => !nombre || l.name.toLowerCase().includes(nombre))
      .filter((l) => !pais || l.country.name.toLowerCase() === pais);
    return responder({ data: encontradas.slice(offset, offset + Number(q.get("limit") ?? 10)) });
  }

  if (url.pathname.endsWith("/matches")) {
    const limit = Number(q.get("limit") ?? 100);
    const offset = Number(q.get("offset") ?? 0);
    const fecha = q.get("date") ?? new Date().toISOString().slice(0, 10);
    const leagueId = q.get("leagueId");

    const elegidas = leagueId ? ligas.filter((l) => l.id === Number(leagueId)) : ligas;
    // 12 partidos por liga, para que el barrido del día tenga que paginar
    const todos = elegidas.flatMap((l) => partidosDe(l, fecha, 12, 1));
    return responder({ data: todos.slice(offset, offset + limit) });
  }

  if (url.pathname.includes("/events/")) {
    const id = Number(url.pathname.split("/").pop());
    if (!id) return responder({ error: "falta el id" }, 400);
    const base = (id % 7) + 1;
    const eventos = [
      { type: "Goal", minute: 23, team: { id: 7000 + base }, player: { name: `Jugador Prueba ${base}` }, assist: { name: `Jugador Prueba ${base + 1}` } },
      { type: "Yellow Card", minute: 41, team: { id: 7000 + base + 1 }, player: { name: `Jugador Prueba ${base + 2}` } },
      { type: "Goal", minute: 58, team: { id: 7000 + base + 1 }, player: { name: `Jugador Prueba ${base + 2}` } },
      { type: "Substitution", minute: 70, team: { id: 7000 + base }, playerIn: { name: `Jugador Prueba ${base + 3}` }, playerOut: { name: `Jugador Prueba ${base}` } },
    ];
    return responder({ data: eventos });
  }

  if (url.pathname.endsWith("/standings")) {
    const leagueId = Number(q.get("leagueId"));
    if (!leagueId || !q.get("season")) return responder({ error: "faltan leagueId y season" }, 400);
    const filas = Array.from({ length: 20 }, (_, i) => ({
      position: i + 1,
      points: 60 - i * 2,
      team: equipo(i + 1),
      total: {
        games: 20,
        wins: 18 - i,
        draws: 1,
        loses: 1 + i,
        scoredGoals: 40 - i,
        receivedGoals: 10 + i,
      },
    }));
    return responder([{ name: "", standings: filas }]);
  }

  responder({ error: "ruta no simulada" }, 404);
});

servidor.listen(puerto, "127.0.0.1", () => {
  console.log(`API de prueba en http://127.0.0.1:${puerto} (datos inventados)`);
});
