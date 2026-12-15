import { anotarCabeceras, BudgetExhausted, limiteVigente, reserveRequest, today } from "./budget";
import { arreglarTextos } from "@/lib/texto";

const DEFAULT_BASE = "https://soccer.highlightly.net";
const TIMEOUT_MS = 15_000;
const MAX_INTENTOS = 3;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Cuántas consultas gastó esta ejecución, para anotarlo en sync_runs. */
export class RequestCounter {
  used = 0;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Una consulta a la API. Reserva presupuesto antes de salir y cuenta
 * cada reintento, porque el plan los cobra igual.
 */
export async function apiGet<T = unknown>(
  path: string,
  params: Record<string, string | number | undefined> = {},
  counter?: RequestCounter,
): Promise<T> {
  const key = process.env.HIGHLIGHTLY_API_KEY;
  if (!key) throw new ApiError("Falta HIGHLIGHTLY_API_KEY");

  const base = process.env.HIGHLIGHTLY_BASE_URL || DEFAULT_BASE;
  const url = new URL(path.replace(/^\/+/, ""), base.endsWith("/") ? base : `${base}/`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }

  let ultimo: ApiError | undefined;

  for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
    if (!(await reserveRequest())) throw new BudgetExhausted(today(), await limiteVigente());
    if (counter) counter.used++;

    let res: Response;
    try {
      res = await fetch(url, {
        headers: { "x-rapidapi-key": key, accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (e) {
      ultimo = new ApiError(`No se pudo conectar: ${e instanceof Error ? e.message : String(e)}`);
      if (intento < MAX_INTENTOS) await espera(1000 * intento);
      continue;
    }

    try {
      await anotarCabeceras(
        res.headers.get("x-ratelimit-requests-limit"),
        res.headers.get("x-ratelimit-requests-remaining"),
      );
    } catch (e) {
      console.error("anotarCabeceras", e);
    }

    if (res.ok) {
      try {
        return arreglarTextos(await res.json()) as T;
      } catch {
        throw new ApiError("La respuesta no es JSON válido", res.status);
      }
    }

    const cuerpo = await res.text().catch(() => "");
    ultimo = new ApiError(`La API respondió ${res.status}: ${cuerpo.slice(0, 200)}`, res.status);

    // Reintenta solo lo que puede mejorar solo
    if (res.status !== 429 && res.status < 500) throw ultimo;
    if (intento < MAX_INTENTOS) await espera(res.status === 429 ? 3000 * intento : 1000 * intento);
  }

  throw ultimo ?? new ApiError("Falló sin motivo conocido");
}
