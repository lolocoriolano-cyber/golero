/** Visitantes y conectados para el panel de administración (tabla site_visitors). */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/** Cuánto tiempo sin señal para dejar de contar a alguien como conectado. */
export const MINUTOS_CONECTADO = 3;

/** El día en hora de Argentina, AAAA-MM-DD. */
export const diaArgentina = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

const filas = <T>(r: unknown) => ((r as Array<T[]>)[0] ?? []) as T[];

export type Conectado = {
  path: string | null;
  device: string | null;
  pages: number;
  firstAt: Date;
  lastAt: Date;
  usuario: string | null;
};

/**
 * RPM estimado (dólares por cada 1000 páginas vistas) para tráfico de
 * Latinoamérica. Es una estimación para el panel, no lo que paga AdSense.
 */
export const RPM_MIN = 0.5;
export const RPM_MAX = 2;

export async function visitas() {
  const ahora = new Date();
  const hoy = diaArgentina(ahora);
  const dia = (n: number) => diaArgentina(new Date(ahora.getTime() - n * 86400000));
  const corte = new Date(ahora.getTime() - MINUTOS_CONECTADO * 60000);

  const [resumen, conectados, porDia, paginas] = await Promise.all([
    db.execute(sql`
      SELECT
        SUM(day = ${hoy}) AS hoy,
        SUM(CASE WHEN day = ${hoy} THEN pages ELSE 0 END) AS paginasHoy,
        SUM(day = ${dia(1)}) AS ayer,
        COUNT(DISTINCT CASE WHEN day >= ${dia(6)} THEN visitor_id END) AS semana,
        COUNT(DISTINCT CASE WHEN day >= ${dia(29)} THEN visitor_id END) AS mes,
        SUM(CASE WHEN day >= ${dia(29)} THEN pages ELSE 0 END) AS paginasMes,
        COUNT(DISTINCT CASE WHEN day >= ${dia(29)} THEN day END) AS diasMes,
        COUNT(DISTINCT visitor_id) AS total
      FROM site_visitors WHERE day >= ${dia(400)}`),
    db.execute(sql`
      SELECT v.path, v.device, v.pages, v.first_at AS firstAt, v.last_at AS lastAt,
        COALESCE(u.username, u.display_name) AS usuario
      FROM site_visitors v LEFT JOIN users u ON u.id = v.user_id
      WHERE v.last_at >= ${corte}
      ORDER BY v.last_at DESC LIMIT 100`),
    db.execute(sql`
      SELECT day, COUNT(*) AS visitantes, SUM(pages) AS paginas, SUM(user_id IS NOT NULL) AS conCuenta
      FROM site_visitors WHERE day >= ${dia(13)} GROUP BY day ORDER BY day DESC`),
    db.execute(sql`
      SELECT path, COUNT(*) AS visitantes FROM site_visitors
      WHERE day = ${hoy} AND path IS NOT NULL GROUP BY path ORDER BY visitantes DESC LIMIT 10`),
  ]);

  const r = filas<Record<string, unknown>>(resumen)[0] ?? {};
  const num = (v: unknown) => Number(v ?? 0);
  return {
    hoy: num(r.hoy),
    paginasHoy: num(r.paginasHoy),
    ayer: num(r.ayer),
    semana: num(r.semana),
    mes: num(r.mes),
    paginasMes: num(r.paginasMes),
    /** Días con datos dentro de los últimos 30 (el conteo arrancó hace poco). */
    diasMes: num(r.diasMes),
    total: num(r.total),
    conectados: filas<Conectado>(conectados),
    porDia: filas<{ day: string; visitantes: number; paginas: number; conCuenta: number }>(porDia),
    paginas: filas<{ path: string; visitantes: number }>(paginas),
  };
}
