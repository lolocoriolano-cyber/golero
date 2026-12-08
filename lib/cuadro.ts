/**
 * Arma el cuadro de eliminación (dieciseisavos, octavos, cuartos, semifinal y
 * final) a partir de los partidos guardados. No consulta la API ni inventa
 * cruces: si una ronda todavía no tiene partidos, sus llaves quedan «por
 * definir».
 *
 * La API nombra las rondas en inglés y no siempre igual («Round of 16»,
 * «8th Finals», «Quarter-finals»…), así que se reconocen por patrón. Algunas
 * ligas anteponen la fase («Clausura - Quarter-finals»): en ese caso se
 * muestra la fase más reciente.
 */
import type { MatchRow } from "@/lib/queries";

export type Etapa = "playoffs" | "dieciseisavos" | "octavos" | "cuartos" | "semifinal" | "final";

const ETAPAS: Array<{ clave: Etapa; nombre: string; llaves: number | null }> = [
  { clave: "playoffs", nombre: "Playoffs", llaves: null },
  { clave: "dieciseisavos", nombre: "Dieciseisavos", llaves: 16 },
  { clave: "octavos", nombre: "Octavos de final", llaves: 8 },
  { clave: "cuartos", nombre: "Cuartos de final", llaves: 4 },
  { clave: "semifinal", nombre: "Semifinales", llaves: 2 },
  { clave: "final", nombre: "Final", llaves: 1 },
];

/** Reconoce la ronda. Devuelve null para fases de grupos, ligas y previas. */
export function etapaDe(ronda: string): Etapa | "tercer" | null {
  const r = ronda.trim();
  if (/3rd|third/i.test(r)) return "tercer";
  if (/semi/i.test(r)) return "semifinal";
  if (/quarter|4th final/i.test(r)) return "cuartos";
  if (/round of 16|8th final|1\/8/i.test(r)) return "octavos";
  if (/round of 32|16th final|1\/16/i.test(r)) return "dieciseisavos";
  if (/(^|- )finals?$/i.test(r)) return "final";
  if (/knockout.*play-?off|^play-?offs?$/i.test(r)) return "playoffs";
  return null;
}

/** «Clausura - Quarter-finals» → «Clausura»; sin prefijo → "". */
function faseDe(ronda: string): string {
  const i = ronda.lastIndexOf(" - ");
  return i > 0 ? ronda.slice(0, i).trim() : "";
}

export type EquipoLlave = {
  id: number;
  nombre: string;
  escudo: string | null;
  /** Goles en el global, si ya se jugó algún partido. */
  goles: number | null;
  ganador: boolean;
};

export type PartidoLlave = {
  id: number;
  fecha: Date;
  estado: string;
  local: string;
  visitante: string;
  golesLocal: number | null;
  golesVisitante: number | null;
  penales: string | null;
};

export type Llave = {
  clave: string;
  equipos: [EquipoLlave, EquipoLlave] | null; // null: por definir
  partidos: PartidoLlave[];
  /** Penales del último partido, si la serie se definió así. */
  penales: string | null;
};

export type Ronda = { clave: Etapa; nombre: string; llaves: Llave[] };

export type Cuadro = { fase: string; rondas: Ronda[]; tercerPuesto: Llave | null };

const terminado = (m: MatchRow) => m.status === "finished";

function penalesDe(texto: string | null): [number, number] | null {
  if (!texto) return null;
  const m = /(\d+)\s*[-:]\s*(\d+)/.exec(texto);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function armarLlave(partidos: MatchRow[]): Llave {
  const ordenados = [...partidos].sort((a, b) => a.kickoffAt.getTime() - b.kickoffAt.getTime());
  const primero = ordenados[0];
  const a = { id: primero.homeTeamId, nombre: primero.homeName, escudo: primero.homeLogo };
  const b = { id: primero.awayTeamId, nombre: primero.awayName, escudo: primero.awayLogo };

  let golesA = 0;
  let golesB = 0;
  let jugados = 0;
  for (const m of ordenados) {
    if (m.homeGoals === null || m.awayGoals === null) continue;
    if (m.status !== "finished" && m.status !== "live") continue;
    jugados++;
    if (m.homeTeamId === a.id) {
      golesA += m.homeGoals;
      golesB += m.awayGoals;
    } else {
      golesA += m.awayGoals;
      golesB += m.homeGoals;
    }
  }

  // Hay ganador solo cuando terminaron todos los partidos de la serie.
  const ultimo = ordenados[ordenados.length - 1];
  const cerrada = ordenados.every(terminado);
  let ganaA = false;
  let ganaB = false;
  let penales: string | null = null;
  if (cerrada && jugados > 0) {
    if (golesA !== golesB) {
      ganaA = golesA > golesB;
      ganaB = !ganaA;
    } else {
      const p = penalesDe(ultimo.penalties);
      if (p && p[0] !== p[1]) {
        const ganaLocal = p[0] > p[1];
        const localEsA = ultimo.homeTeamId === a.id;
        ganaA = ganaLocal === localEsA;
        ganaB = !ganaA;
        penales = localEsA ? `${p[0]}-${p[1]}` : `${p[1]}-${p[0]}`;
      }
    }
  }

  return {
    clave: [a.id, b.id].sort((x, y) => x - y).join("-"),
    equipos: [
      { ...a, goles: jugados > 0 ? golesA : null, ganador: ganaA },
      { ...b, goles: jugados > 0 ? golesB : null, ganador: ganaB },
    ],
    partidos: ordenados.map((m) => ({
      id: m.id,
      fecha: m.kickoffAt,
      estado: m.status,
      local: m.homeName,
      visitante: m.awayName,
      golesLocal: m.homeGoals,
      golesVisitante: m.awayGoals,
      penales: m.penalties,
    })),
    penales,
  };
}

function llavesDe(partidos: MatchRow[]): Llave[] {
  const porCruce = new Map<string, MatchRow[]>();
  for (const m of partidos) {
    const k = [m.homeTeamId, m.awayTeamId].sort((x, y) => x - y).join("-");
    porCruce.set(k, [...(porCruce.get(k) ?? []), m]);
  }
  return [...porCruce.values()]
    .map(armarLlave)
    .sort((x, y) => x.partidos[0].fecha.getTime() - y.partidos[0].fecha.getTime());
}

const idsDe = (l: Llave) => (l.equipos ? l.equipos.map((e) => e.id) : []);

/**
 * Ordena cada ronda según la siguiente, de la final hacia atrás, para que
 * cada llave quede a la altura de la que alimenta. Lo que no se puede ubicar
 * (rondas todavía sin jugar) va al final, por fecha.
 */
function ordenarComoArbol(rondas: Ronda[]) {
  for (let i = rondas.length - 2; i >= 0; i--) {
    const siguiente = rondas[i + 1].llaves;
    const actual = rondas[i].llaves;
    const ordenadas: Llave[] = [];
    const usadas = new Set<string>();
    for (const s of siguiente) {
      for (const id of idsDe(s)) {
        const l = actual.find((x) => !usadas.has(x.clave) && idsDe(x).includes(id));
        if (l) {
          ordenadas.push(l);
          usadas.add(l.clave);
        }
      }
    }
    rondas[i].llaves = [...ordenadas, ...actual.filter((x) => !usadas.has(x.clave))];
  }
}

export function armarCuadro(partidos: MatchRow[]): Cuadro | null {
  const conEtapa = partidos
    .filter((m) => m.round)
    .map((m) => ({ m, etapa: etapaDe(m.round as string), fase: faseDe(m.round as string) }))
    .filter((x) => x.etapa !== null);
  if (conEtapa.length === 0) return null;

  // Si hay varias fases con eliminación (Apertura y Clausura), la más reciente.
  const ultimaPorFase = new Map<string, number>();
  for (const x of conEtapa) {
    ultimaPorFase.set(x.fase, Math.max(ultimaPorFase.get(x.fase) ?? 0, x.m.kickoffAt.getTime()));
  }
  const fase = [...ultimaPorFase.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const deFase = conEtapa.filter((x) => x.fase === fase);

  const rondas: Ronda[] = [];
  let tercerPuesto: Llave | null = null;
  for (const e of ETAPAS) {
    const ps = deFase.filter((x) => x.etapa === e.clave).map((x) => x.m);
    rondas.push({ clave: e.clave, nombre: e.nombre, llaves: llavesDe(ps) });
  }
  const tercero = deFase.filter((x) => x.etapa === "tercer").map((x) => x.m);
  if (tercero.length > 0) tercerPuesto = llavesDe(tercero)[0] ?? null;

  // Desde la primera ronda con partidos hasta la final. Las rondas siguientes
  // sin partidos se muestran igual, con llaves por definir.
  const primera = rondas.findIndex((r) => r.llaves.length > 0);
  const visibles = rondas.slice(primera);
  for (const r of visibles) {
    const def = ETAPAS.find((e) => e.clave === r.clave);
    const esperadas = def?.llaves ?? r.llaves.length;
    for (let i = r.llaves.length; i < esperadas; i++) {
      r.llaves.push({ clave: `${r.clave}-pendiente-${i}`, equipos: null, partidos: [], penales: null });
    }
  }
  // Los playoffs no son parte del árbol: van solo si son la primera ronda.
  const arbol = visibles.filter((r, i) => r.clave !== "playoffs" || i === 0);
  ordenarComoArbol(arbol.filter((r) => r.clave !== "playoffs"));

  return { fase, rondas: arbol, tercerPuesto };
}
