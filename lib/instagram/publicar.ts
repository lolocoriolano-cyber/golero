/**
 * Publicaciones automáticas en Instagram. Corre en cada vuelta del cron y
 * publica apenas pasa algo:
 *
 * - Campeones (cuando termina una final que define un título).
 * - Resultados finales de partidos de equipos grandes (lib/instagram/grandes.ts).
 * - Previas de partidos de equipos grandes, unas horas antes.
 * - Goles en vivo de esos partidos, como historias.
 * - Una promoción del sitio por día.
 *
 * Límites propios (además del de Instagram, 50 por día): IG_MAX_POR_DIA
 * publicaciones en el feed (12 por defecto) y IG_MAX_HISTORIAS historias
 * (15), en 24 horas. Entre dos del feed pasan al menos 30 minutos, salvo los
 * campeones. Cada cosa se publica una sola vez (tabla instagram_posts).
 *
 * Dos formas de publicar:
 * - Directo con la API de Instagram: IG_USER_ID e IG_ACCESS_TOKEN.
 * - Con Make.com: MAKE_WEBHOOK_URL. Golero le manda a ese webhook la imagen y
 *   el texto de cada publicación, y un escenario de Make la sube a Instagram.
 *   Así no hace falta crear una app de Meta. Las historias (goles en vivo) no
 *   van por Make: solo publicaciones del feed.
 * Sin ninguna de las dos no hace nada.
 * Opcionales: IG_GRAPH_HOST (graph.instagram.com, para «Instagram API with
 * Instagram Login»; graph.facebook.com si el token es de una página de
 * Facebook), IG_GRAPH_VERSION (v26.0) e IG_ACTIVO=0 para pausarlo.
 */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { campeonesRecientes } from "@/lib/campeones/recientes";
import { nombreDeCompeticion } from "@/lib/campeones";
import { eventsOfMatch } from "@/lib/queries";
import { ronda } from "@/lib/traducir";
import { esGrande } from "./grandes";
import { HASHTAGS, PROMOS } from "./textos";
import { diaArgentina } from "@/lib/visitas";

const HOST = process.env.IG_GRAPH_HOST || "graph.instagram.com";
const VERSION = process.env.IG_GRAPH_VERSION || "v26.0";
const MAX_FEED = Number(process.env.IG_MAX_POR_DIA) || 12;
const MAX_HISTORIAS = Number(process.env.IG_MAX_HISTORIAS) || 15;
const ENTRE_POSTS_MS = 30 * 60 * 1000;

type Fila = Record<string, unknown>;
const filas = <T = Fila>(r: unknown) => ((r as Array<T[]>)[0] ?? []) as T[];

type Candidato = {
  clave: string;
  tipo: "campeon" | "resultado" | "previa" | "gol" | "promo";
  formato: "feed" | "historia";
  imagen: string;
  caption?: string;
};

// ---------------------------------------------------------------------------
// Configuración y token
// ---------------------------------------------------------------------------

const porApi = () => Boolean(process.env.IG_USER_ID && process.env.IG_ACCESS_TOKEN);
/** La dirección del webhook, sin espacios ni comillas que se cuelen al pegarla en el hosting. */
const urlMake = () => (process.env.MAKE_WEBHOOK_URL ?? "").trim().replace(/^["'<]+|["'>]+$/g, "").trim();
const porMake = () => !porApi() && /^https:\/\//.test(urlMake());

export function instagramConfigurado(): boolean {
  return (porApi() || porMake()) && process.env.IG_ACTIVO !== "0";
}

export const modoInstagram = () => (porApi() ? "api" : porMake() ? "make" : null);

/** Le pasa la publicación al escenario de Make, que la sube a Instagram. */
async function enviarAMake(c: Candidato): Promise<string> {
  const url = urlMake();
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("MAKE_WEBHOOK_URL no es una dirección válida: revisá que esté completa.");
  }
  let r: Response;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ imagen: c.imagen, texto: c.caption ?? "", tipo: c.tipo, clave: c.clave }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    // «fetch failed» solo no dice nada: se agrega el motivo (dirección inexistente, tiempo agotado…).
    const causa = (e as { cause?: { code?: string; message?: string } })?.cause;
    const motivo = causa?.code === "ENOTFOUND" ? "esa dirección no existe (revisá que esté bien copiada)" : (causa?.code ?? causa?.message ?? (e instanceof Error ? e.message : String(e)));
    throw new Error(`No se pudo conectar con Make (${host}): ${motivo}`);
  }
  if (!r.ok) throw new Error(`Make respondió ${r.status}: ${(await r.text().catch(() => "")).slice(0, 120)}`);
  return "make";
}

async function leerAjuste(clave: string): Promise<{ valor: string | null; fecha: Date } | null> {
  const r = filas<{ valor: string | null; actualizado_el: Date }>(
    await db.execute(sql`SELECT valor, actualizado_el FROM ajustes WHERE clave = ${clave}`),
  )[0];
  return r ? { valor: r.valor, fecha: new Date(r.actualizado_el) } : null;
}

async function guardarAjuste(clave: string, valor: string) {
  await db.execute(sql`
    INSERT INTO ajustes (clave, valor, actualizado_el) VALUES (${clave}, ${valor}, NOW())
    ON DUPLICATE KEY UPDATE valor = VALUES(valor), actualizado_el = VALUES(actualizado_el)`);
}

/**
 * El token de Instagram Login dura 60 días: cada 20 se renueva y el nuevo se
 * guarda en la base. Si el de las variables de entorno cambia, se usa ese.
 */
async function token(): Promise<string> {
  const delEntorno = process.env.IG_ACCESS_TOKEN!;
  const guardado = await leerAjuste("ig_token");
  const base = await leerAjuste("ig_token_base");
  // Si cambiaron el token en el hosting, manda el nuevo.
  if (!guardado?.valor || base?.valor !== delEntorno.slice(-12)) {
    await guardarAjuste("ig_token", delEntorno);
    await guardarAjuste("ig_token_base", delEntorno.slice(-12));
    return delEntorno;
  }
  if (HOST === "graph.instagram.com" && Date.now() - guardado.fecha.getTime() > 20 * 86400_000) {
    try {
      const r = await fetch(
        `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(guardado.valor)}`,
        { signal: AbortSignal.timeout(15000) },
      );
      const j = (await r.json()) as { access_token?: string };
      if (j.access_token) {
        await guardarAjuste("ig_token", j.access_token);
        return j.access_token;
      }
    } catch (e) {
      console.error("[instagram:token]", e instanceof Error ? e.message : e);
    }
  }
  return guardado.valor;
}

// ---------------------------------------------------------------------------
// API de Instagram
// ---------------------------------------------------------------------------

async function llamar(ruta: string, params: Record<string, string>, metodo: "GET" | "POST" = "POST") {
  const url = `https://${HOST}/${VERSION}/${ruta}`;
  const cuerpo = new URLSearchParams(params);
  const r = await fetch(metodo === "GET" ? `${url}?${cuerpo}` : url, {
    method: metodo,
    body: metodo === "POST" ? cuerpo : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const j = (await r.json().catch(() => ({}))) as { id?: string; status_code?: string; error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message ?? `Instagram respondió ${r.status}`);
  return j;
}

async function publicar(c: Candidato, tk: string): Promise<string> {
  const usuario = process.env.IG_USER_ID!;
  const params: Record<string, string> = { image_url: c.imagen, access_token: tk };
  if (c.formato === "historia") params.media_type = "STORIES";
  else if (c.caption) params.caption = c.caption;
  const contenedor = await llamar(`${usuario}/media`, params);
  // Instagram descarga la imagen; se espera a que el contenedor esté listo.
  for (let i = 0; i < 8; i++) {
    const estado = await llamar(contenedor.id!, { fields: "status_code", access_token: tk }, "GET");
    if (estado.status_code === "FINISHED") break;
    if (estado.status_code === "ERROR" || estado.status_code === "EXPIRED") throw new Error(`contenedor ${estado.status_code}`);
    await new Promise((res) => setTimeout(res, 2000));
  }
  const publicado = await llamar(`${usuario}/media_publish`, { creation_id: contenedor.id!, access_token: tk });
  return publicado.id!;
}

// ---------------------------------------------------------------------------
// Qué publicar
// ---------------------------------------------------------------------------

type Partido = {
  id: number;
  status: string;
  kickoffAt: Date;
  homeId: number;
  awayId: number;
  homeName: string;
  awayName: string;
  homeGoals: number | null;
  awayGoals: number | null;
  penalties: string | null;
  round: string | null;
  competicion: string;
};

async function partidos(condicion: ReturnType<typeof sql>): Promise<Partido[]> {
  const r = filas<Partido>(
    await db.execute(sql`
      SELECT m.id, m.status, m.kickoff_at AS kickoffAt, m.home_team_id AS homeId, m.away_team_id AS awayId,
             th.name AS homeName, ta.name AS awayName, m.home_goals AS homeGoals, m.away_goals AS awayGoals,
             m.penalties, m.round, c.name AS competicion
      FROM matches m
        JOIN competitions c ON c.id = m.competition_id
        JOIN teams th ON th.id = m.home_team_id
        JOIN teams ta ON ta.id = m.away_team_id
      WHERE ${condicion}
      ORDER BY c.priority ASC, m.kickoff_at ASC
      LIMIT 300`),
  );
  return r
    .map((p) => ({ ...p, id: Number(p.id), homeId: Number(p.homeId), awayId: Number(p.awayId), kickoffAt: new Date(p.kickoffAt) }))
    .filter((p) => esGrande(p.homeId, p.homeName) || esGrande(p.awayId, p.awayName));
}

// Con «.jpg» al final de la ruta: algunos servicios miran la extensión.
const img = (ruta: string) => {
  const [camino, query] = ruta.split("?");
  return `${SITE_URL}${camino}.jpg?${query ? `${query}&` : ""}v=${Date.now()}`;
};
const hora = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });
const pie = `\n\nResultados, formaciones y estadísticas en golero.net (link en la bio)\n${HASHTAGS}`;
const competicionDe = (p: Partido) => [p.competicion, p.round ? ronda(p.round) : null].filter(Boolean).join(" · ");

async function candidatos(): Promise<Candidato[]> {
  const lista: Candidato[] = [];

  // 1. Campeones de las últimas 18 horas.
  for (const c of await campeonesRecientes(18)) {
    const comp = nombreDeCompeticion(c.slug);
    lista.push({
      clave: `campeon:${c.slug}:${c.titulo}`.slice(0, 120),
      tipo: "campeon",
      formato: "feed",
      imagen: img(`/ig/campeon/${c.equipoId}?t=${encodeURIComponent(c.titulo)}&c=${encodeURIComponent(comp)}`),
      caption: `🏆 ¡${c.equipo.toUpperCase()} CAMPEÓN! ${c.equipo} ganó ${comp} ${c.titulo}.${pie}`,
    });
  }

  // 2. Resultados finales de las últimas 8 horas.
  for (const p of await partidos(sql`m.status = 'finished' AND m.kickoff_at >= NOW() - INTERVAL 8 HOUR`)) {
    if (p.homeGoals === null || p.awayGoals === null) continue;
    const goles = (await eventsOfMatch(p.id)).filter((e) => (e.kind === "goal" || e.kind === "penalty") && e.playerName);
    const autores = goles.map((g) => `${g.playerName}${g.minute !== null ? ` ${g.minute}'` : ""}`).join(", ");
    const pen = p.penalties ? ` (penales ${p.penalties.replace(/\s/g, "")})` : "";
    lista.push({
      clave: `resultado:${p.id}`,
      tipo: "resultado",
      formato: "feed",
      imagen: img(`/ig/resultado/${p.id}`),
      caption: `FINAL | ${p.homeName} ${p.homeGoals}-${p.awayGoals} ${p.awayName}${pen}\n${competicionDe(p)}${autores ? `\n\n⚽ ${autores}` : ""}${pie}`,
    });
  }

  // 3. Previas: partidos que empiezan dentro de 1:30 a 6 horas.
  for (const p of await partidos(
    sql`m.status = 'scheduled' AND m.kickoff_at BETWEEN NOW() + INTERVAL 90 MINUTE AND NOW() + INTERVAL 6 HOUR`,
  )) {
    lista.push({
      clave: `previa:${p.id}`,
      tipo: "previa",
      formato: "feed",
      imagen: img(`/ig/previa/${p.id}`),
      caption: `PREVIA | ${p.homeName} vs ${p.awayName}\n🕘 Hoy ${hora.format(p.kickoffAt)} (hora argentina) · ${competicionDe(p)}\n\n¿Quién gana? Dejá tu resultado en los comentarios 👇 y seguilo en vivo en golero.net (link en la bio)\n${HASHTAGS}`,
    });
  }

  // 4. Una promoción por día, entre las 12 y las 22 de Argentina.
  const ahora = new Date();
  const horaAr = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/Argentina/Buenos_Aires" }).format(ahora));
  if (horaAr >= 12 && horaAr < 22) {
    const dia = diaArgentina(ahora);
    const n = Math.floor(Date.parse(dia) / 86400_000) % PROMOS.length;
    lista.push({
      clave: `promo:${dia}`,
      tipo: "promo",
      formato: "feed",
      imagen: img(`/ig/promo/${n}`),
      caption: `${PROMOS[n].caption}\n\nEntrá gratis en golero.net (link en la bio)\n${HASHTAGS}`,
    });
  }

  // 5. Goles en vivo (historias): un gol nuevo cuando cambia el marcador.
  for (const p of await partidos(sql`m.status = 'live' AND m.kickoff_at >= NOW() - INTERVAL 4 HOUR`)) {
    const h = p.homeGoals ?? 0;
    const a = p.awayGoals ?? 0;
    if (h + a === 0) continue;
    const ultimo = filas<{ clave: string }>(
      await db.execute(sql`SELECT clave FROM instagram_posts WHERE clave LIKE ${`gol:${p.id}:%`} ORDER BY creado_el DESC LIMIT 1`),
    )[0];
    const [ah, aa] = ultimo ? ultimo.clave.split(":")[2].split("-").map(Number) : [0, 0];
    if (h < ah || a < aa || (h === ah && a === aa)) continue; // sin goles nuevos (o anulado)
    const lado = h > ah ? "local" : "visitante";
    lista.push({ clave: `gol:${p.id}:${h}-${a}`, tipo: "gol", formato: "historia", imagen: img(`/ig/gol/${p.id}?lado=${lado}`) });
  }

  return lista;
}

// ---------------------------------------------------------------------------
// Una vuelta
// ---------------------------------------------------------------------------

export async function publicarEnInstagram(tiempoMs = 40_000) {
  if (!instagramConfigurado()) return { activo: false as const };
  const inicio = Date.now();
  const publicadas: string[] = [];
  const errores: string[] = [];

  const lista = await candidatos();
  if (lista.length === 0) return { activo: true as const, publicadas, errores };

  const hechas = new Set(
    filas<{ clave: string }>(
      await db.execute(sql`SELECT clave FROM instagram_posts WHERE clave IN (${sql.join(lista.map((c) => sql`${c.clave}`), sql`, `)})`),
    ).map((f) => f.clave),
  );
  const cuenta = filas<{ feed: number; historias: number; ultimo: Date | null }>(
    await db.execute(sql`
      SELECT SUM(formato = 'feed') AS feed, SUM(formato = 'historia') AS historias,
             MAX(CASE WHEN formato = 'feed' THEN creado_el END) AS ultimo
      FROM instagram_posts WHERE media_id IS NOT NULL AND creado_el >= NOW() - INTERVAL 24 HOUR`),
  )[0];
  let feed = Number(cuenta?.feed ?? 0);
  let historias = Number(cuenta?.historias ?? 0);
  let ultimoFeed = cuenta?.ultimo ? new Date(cuenta.ultimo).getTime() : 0;

  const make = modoInstagram() === "make";
  const tk = make ? "" : await token();
  let feedEnEstaVuelta = 0;
  for (const c of lista) {
    if (hechas.has(c.clave)) continue;
    if (Date.now() - inicio > tiempoMs) break;
    if (c.formato === "feed") {
      if (feed >= MAX_FEED || feedEnEstaVuelta >= 1) continue;
      // Espaciadas, salvo un campeón, que va apenas pasa.
      if (c.tipo !== "campeon" && Date.now() - ultimoFeed < ENTRE_POSTS_MS) continue;
    } else if (make || historias >= MAX_HISTORIAS) continue;

    try {
      const id = make ? await enviarAMake(c) : await publicar(c, tk);
      await db.execute(sql`INSERT IGNORE INTO instagram_posts (clave, tipo, formato, creado_el, media_id) VALUES (${c.clave}, ${c.tipo}, ${c.formato}, NOW(), ${id})`);
      publicadas.push(c.clave);
      if (c.formato === "feed") {
        feed++;
        feedEnEstaVuelta++;
        ultimoFeed = Date.now();
      } else historias++;
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 290);
      errores.push(`${c.clave}: ${msg}`);
      // Se anota para no reintentar lo mismo en cada vuelta. Si el problema es
      // de la cuenta o del token, se corta la vuelta.
      await db.execute(sql`INSERT IGNORE INTO instagram_posts (clave, tipo, formato, creado_el, error) VALUES (${c.clave}, ${c.tipo}, ${c.formato}, NOW(), ${msg})`);
      if (/token|oauth|permission|session|authoriz/i.test(msg)) break;
    }
  }
  return { activo: true as const, publicadas, errores };
}

/** Para el panel de administración. */
export async function estadoInstagram() {
  const ultimas = filas<{ clave: string; tipo: string; formato: string; creado_el: Date; media_id: string | null; error: string | null }>(
    await db.execute(sql`SELECT clave, tipo, formato, creado_el, media_id, error FROM instagram_posts ORDER BY creado_el DESC LIMIT 15`),
  );
  const hoy = filas<{ feed: number; historias: number }>(
    await db.execute(sql`
      SELECT SUM(formato = 'feed') AS feed, SUM(formato = 'historia') AS historias
      FROM instagram_posts WHERE media_id IS NOT NULL AND creado_el >= NOW() - INTERVAL 24 HOUR`),
  )[0];
  return {
    configurado: instagramConfigurado(),
    modo: modoInstagram(),
    feed: Number(hoy?.feed ?? 0),
    historias: Number(hoy?.historias ?? 0),
    maxFeed: MAX_FEED,
    maxHistorias: MAX_HISTORIAS,
    ultimas,
  };
}

/**
 * Publica ya una promoción, sin esperar el horario ni los topes. Para probar
 * la conexión desde el panel de administración.
 */
export async function publicarPrueba(): Promise<{ ok: boolean; mensaje: string }> {
  if (!instagramConfigurado()) return { ok: false, mensaje: "Instagram no está configurado (falta MAKE_WEBHOOK_URL o IG_USER_ID e IG_ACCESS_TOKEN)." };
  const n = Math.floor(Date.now() / 1000) % PROMOS.length;
  const c: Candidato = {
    clave: `prueba:${Date.now()}`,
    tipo: "promo",
    formato: "feed",
    imagen: img(`/ig/promo/${n}`),
    caption: `${PROMOS[n].caption}\n\nEntrá gratis en golero.net (link en la bio)\n${HASHTAGS}`,
  };
  try {
    const id = modoInstagram() === "make" ? await enviarAMake(c) : await publicar(c, await token());
    await db.execute(sql`INSERT IGNORE INTO instagram_posts (clave, tipo, formato, creado_el, media_id) VALUES (${c.clave}, ${c.tipo}, ${c.formato}, NOW(), ${id})`);
    return {
      ok: true,
      mensaje:
        modoInstagram() === "make"
          ? "Enviada a Make. En unos segundos debería aparecer en Instagram; si no, revisá el historial del escenario en Make."
          : "Publicada en Instagram.",
    };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 290);
    await db.execute(sql`INSERT IGNORE INTO instagram_posts (clave, tipo, formato, creado_el, error) VALUES (${c.clave}, ${c.tipo}, ${c.formato}, NOW(), ${msg})`);
    return { ok: false, mensaje: msg };
  }
}
