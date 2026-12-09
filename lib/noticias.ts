/**
 * Noticias: titulares de diarios que publican sus notas por RSS para que
 * otros sitios las enlacen. Se guarda solo el título, el enlace y la fecha;
 * la nota completa se lee en el diario. No gasta consultas de Highlightly.
 *
 * Fuentes revisadas a mano (diciembre de 2026). Otros diarios (Olé, TyC,
 * Clarín, AS, Marca, Mundo Deportivo) no permiten el acceso automático y no
 * se usan. Fabrizio Romano publica en redes, que no tienen un canal abierto.
 */
import { createHash } from "node:crypto";
import { desc, eq, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { news } from "@/lib/db/schema";

const FUENTES = [
  { nombre: "La Nación", url: "https://www.lanacion.com.ar/arc/outboundfeeds/rss/category/deportes/futbol/?outputType=xml", soloFutbol: false },
  // Infobae no tiene un feed solo de fútbol: se filtra el de deportes (`soloFutbol`).
  { nombre: "Infobae", url: "https://www.infobae.com/arc/outboundfeeds/rss/category/deportes/", soloFutbol: true },
];

/** Cada cuánto se vuelven a leer los diarios. */
const CADA_MS = 20 * 60 * 1000;
/** Las notas viejas se borran. */
const DIAS_GUARDADAS = 7;

/** Deportes que no son fútbol, para filtrar los feeds generales de deportes. */
const OTRO_DEPORTE =
  /\b(tenis|boxeo|boxeador|nba|básquet|basquet|rugby|pumas|f[oó]rmula 1|\bf1\b|colapinto|automovilismo|golf|v[oó]ley|hockey|leonas|nfl|mlb|ufc|ciclismo|atletismo|nataci[oó]n|polo|tc\b|turismo carretera|dakar|moto ?gp|ajedrez|atleta|olímpic|olimpic|maratón|maraton|next gen|atp|wta|roland garros|wimbledon|us open|knicks|lakers|celtics|warriors|super bowl|patinaje|esquí|handball|balonmano|surf|softbol|béisbol|beisbol|nadal|djokovic|alcaraz|sinner)/i;

/** Palabras que dicen que una nota es de fútbol. */
const FUTBOL =
  /f[uú]tbol|futbolista|\bgol(es|eador|eadores|azo)?\b|club|selecci[oó]n|scaloni|\bdt\b|t[eé]cnico|entrenador|partido|torneo|liga|copa|libertadores|sudamericana|champions|europa league|conference|mundial|eliminatorias|fichaj|refuerzo|pase|arquero|delantero|defensor|volante|mediocampista|estadio|hincha|barra|[aá]rbitro|arbitraje|\bvar\b|penal|campe[oó]n|descenso|ascenso|cl[aá]sico|superclásico|afa|conmebol|fifa|uefa|premier|laliga|serie a|bundesliga|ligue 1|bal[oó]n de oro|messi|dibu|di mar[ií]a|lautaro|juli[aá]n [aá]lvarez|enzo fern[aá]ndez|mac allister|paredes|de paul|cristiano|neymar|mbapp[eé]|haaland|vin[ií]cius|yamal|\bboca\b|\briver\b|racing|independiente|san lorenzo|hurac[aá]n|v[eé]lez|estudiantes|gimnasia|newell|rosario central|talleres|belgrano|lan[uú]s|banfield|riquelme|gallardo|real madrid|bar[çc]a|barcelona|atl[eé]tico de madrid|juventus|\binter\b|\bmilan\b|bayern|\bpsg\b|liverpool|arsenal|manchester|chelsea|tottenham|flamengo|palmeiras|pe[ñn]arol|nacional/i;

/** Títulos que hablan del mercado de pases. */
const FICHAJE =
  /fichaj|refuerzo|transfer|traspaso|mercado de pases|contrat|renov[oó]|renovaci|cl[aá]usula|pr[eé]stamo|se va de|deja (el|la|al)|nuevo jugador|nuevo dt|nuevo entrenador|firm[oó]|incorpor|llega a|oferta (por|de)|compra de|venta de/i;

const decodificar = (t: string) =>
  t
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

const etiqueta = (item: string, nombre: string) => {
  const m = new RegExp(`<${nombre}[^>]*>([\\s\\S]*?)</${nombre}>`, "i").exec(item);
  return m ? decodificar(m[1]) : "";
};

type Nota = { titulo: string; enlace: string; fecha: Date };

/** Lee un RSS sin librerías: alcanza con título, enlace y fecha de cada <item>. */
function leerRss(xml: string): Nota[] {
  const notas: Nota[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const item = m[0];
    const titulo = etiqueta(item, "title");
    const enlace = etiqueta(item, "link");
    const fecha = new Date(etiqueta(item, "pubDate"));
    if (!titulo || !/^https:\/\//.test(enlace) || Number.isNaN(fecha.getTime())) continue;
    notas.push({ titulo, enlace, fecha });
  }
  return notas;
}

/**
 * ¿Es de fútbol? Las fuentes de solo fútbol pasan siempre; las generales de
 * deportes tienen que nombrar algo del fútbol (una palabra del juego, una
 * competición, un club que seguimos o un jugador) y no ser de otro deporte.
 */
function esDeFutbol(titulo: string, clubes: RegExp | null): boolean {
  if (OTRO_DEPORTE.test(titulo)) return false;
  return FUTBOL.test(titulo) || Boolean(clubes?.test(titulo));
}

/** Los nombres de los clubes que seguimos, para reconocerlos en los títulos. */
async function regexClubes(): Promise<RegExp | null> {
  const filas = await db.execute(sql`
    SELECT DISTINCT t.name FROM teams t JOIN standings s ON s.team_id = t.id
    WHERE (t.kind IS NULL OR t.kind = 'club') AND CHAR_LENGTH(t.name) >= 4`);
  const nombres = ((filas as unknown as Array<Array<{ name: string }>>)[0] ?? [])
    .map((f) => f.name.replace(/\b(FC|CF|CA|SC|AC|CD|Club)\b/g, "").trim())
    .filter((n) => n.length >= 4)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (nombres.length === 0) return null;
  return new RegExp(`\\b(${[...new Set(nombres)].join("|")})\\b`, "i");
}

/** Trae los titulares nuevos, si pasaron 20 minutos desde la última vez. */
export async function actualizarNoticias(forzar = false) {
  const ultima = await db.select({ f: sql<Date | null>`MAX(${news.fetchedAt})` }).from(news);
  const desde = ultima[0]?.f ? Date.now() - new Date(ultima[0].f).getTime() : Infinity;
  if (!forzar && desde < CADA_MS) return { omitido: true };

  const ahora = new Date();
  const resultado: Record<string, number | string> = {};
  const clubes = await regexClubes().catch(() => null);

  // Limpieza de lo guardado antes con el filtro anterior.
  const generales = FUENTES.filter((f) => f.soloFutbol).map((f) => f.nombre);
  const guardadas = await db.select({ id: news.id, title: news.title, source: news.source }).from(news);
  for (const g of guardadas) {
    if (generales.includes(g.source) && !esDeFutbol(g.title, clubes)) await db.delete(news).where(eq(news.id, g.id));
  }
  for (const f of FUENTES) {
    try {
      const r = await fetch(f.url, {
        headers: { "user-agent": "GoleroBot/1.0 (https://golero.net; titulares con enlace)", accept: "application/rss+xml, application/xml" },
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const notas = leerRss(await r.text())
        .filter((n) => !f.soloFutbol || esDeFutbol(n.titulo, clubes))
        .filter((n) => ahora.getTime() - n.fecha.getTime() < DIAS_GUARDADAS * 24 * 60 * 60 * 1000)
        .slice(0, 40);
      for (const n of notas) {
        await db
          .insert(news)
          .values({
            id: createHash("sha256").update(n.enlace).digest("hex"),
            source: f.nombre,
            title: n.titulo.slice(0, 300),
            link: n.enlace.slice(0, 600),
            publishedAt: n.fecha,
            fichaje: FICHAJE.test(n.titulo),
            fetchedAt: ahora,
          })
          .onDuplicateKeyUpdate({ set: { title: sql`VALUES(title)`, fetchedAt: sql`VALUES(fetched_at)` } });
      }
      resultado[f.nombre] = notas.length;
    } catch (e) {
      resultado[f.nombre] = e instanceof Error ? e.message : String(e);
    }
  }
  await db.delete(news).where(lt(news.publishedAt, new Date(ahora.getTime() - DIAS_GUARDADAS * 24 * 60 * 60 * 1000)));
  return resultado;
}

export type Titular = { id: string; source: string; title: string; link: string; publishedAt: Date; fichaje: boolean };

/** Los titulares más nuevos; con `soloFichajes`, solo los del mercado de pases. */
export async function ultimasNoticias(limite = 60, soloFichajes = false): Promise<Titular[]> {
  try {
    const q = db
      .select({ id: news.id, source: news.source, title: news.title, link: news.link, publishedAt: news.publishedAt, fichaje: news.fichaje })
      .from(news);
    return await (soloFichajes ? q.where(eq(news.fichaje, true)) : q).orderBy(desc(news.publishedAt)).limit(limite);
  } catch (e) {
    console.error("noticias", e);
    return [];
  }
}
