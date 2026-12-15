/**
 * Imágenes para las publicaciones automáticas de Instagram (lib/instagram).
 * Tienen que ser públicas: Instagram las descarga desde esta dirección.
 *
 *   /ig/resultado/{partido}          resultado final
 *   /ig/previa/{partido}             previa de un partido
 *   /ig/gol/{partido}?lado=local     gol en vivo (historia)
 *   /ig/campeon/{equipo}?t=…&c=…     campeón
 *   /ig/promo/{n}                    promoción del sitio
 *
 * ?f=historia las arma en 1080 × 1920.
 */
import { eventsOfMatch, matchById, teamById } from "@/lib/queries";
import { ronda } from "@/lib/traducir";
import { Escudo, escudo, Formato, GRIS, Marco, responder, TARJETA, VERDE } from "@/lib/instagram/imagen";
import { PROMOS } from "@/lib/instagram/textos";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ tipo: string; id: string }> };

const hora = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });
const dia = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Argentina/Buenos_Aires" });
const minuto = (m: number | null) => (m === null ? "" : `${m}'`);

function Equipo({ nombre, src, size }: { nombre: string; src: string | null; size: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 380 }}>
      <Escudo src={src} nombre={nombre} size={size} />
      <div style={{ display: "flex", marginTop: 28, fontSize: 44, fontWeight: 700, textAlign: "center", justifyContent: "center" }}>{nombre}</div>
    </div>
  );
}

export async function GET(req: Request, ctx: Props) {
  try {
    return await dibujar(req, ctx);
  } catch (e) {
    // El detalle queda en el registro del servidor; afuera, solo el tipo de error.
    console.error("[ig]", e);
    const msg = e instanceof Error ? `${e.name}: ${e.message}`.replace(/\/home\/\S+/g, "…").slice(0, 200) : "error";
    return new Response(`No se pudo dibujar la imagen (${msg})`, { status: 500, headers: { "cache-control": "no-store" } });
  }
}

async function dibujar(req: Request, { params }: Props) {
  const { tipo, id } = await params;
  const url = new URL(req.url);
  const formato: Formato = url.searchParams.get("f") === "historia" || tipo === "gol" ? "historia" : "feed";
  const n = Number(id.replace(/\.(jpe?g|png)$/i, ""));
  if (!Number.isFinite(n)) return new Response("no encontrado", { status: 404 });

  if (tipo === "resultado" || tipo === "previa" || tipo === "gol") {
    const m = await matchById(n);
    if (!m) return new Response("no encontrado", { status: 404 });
    const [local, visita] = await Promise.all([escudo(m.homeLogo), escudo(m.awayLogo)]);
    const comp = [m.competitionName, m.round ? ronda(m.round) : null].filter(Boolean).join(" · ");

    if (tipo === "previa") {
      return responder(
        formato,
        <Marco formato={formato} etiqueta="PREVIA">
          <div style={{ display: "flex", justifyContent: "center", fontSize: 36, color: GRIS, marginBottom: 56, textAlign: "center" }}>{comp}</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Equipo nombre={m.homeName} src={local} size={230} />
            <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: 80, color: VERDE }}>VS</div>
            <Equipo nombre={m.awayName} src={visita} size={230} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 72 }}>
            <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: 120 }}>{hora.format(new Date(m.kickoffAt))}</div>
            <div style={{ display: "flex", fontSize: 38, color: GRIS, marginTop: 8 }}>{`${dia.format(new Date(m.kickoffAt))} · hora de Argentina`}</div>
          </div>
        </Marco>,
      );
    }

    const eventos = await eventsOfMatch(n);
    const goles = eventos.filter((e) => (e.kind === "goal" || e.kind === "penalty") && e.playerName);

    if (tipo === "gol") {
      const lado = url.searchParams.get("lado") === "visitante" ? "visitante" : "local";
      const equipoId = lado === "local" ? m.homeTeamId : m.awayTeamId;
      const nombre = lado === "local" ? m.homeName : m.awayName;
      const ultimo = [...goles].reverse().find((g) => g.teamId === equipoId);
      return responder(
        formato,
        <Marco formato={formato} etiqueta="EN VIVO">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: 190, color: VERDE, lineHeight: 1 }}>¡GOL!</div>
            <div style={{ display: "flex", fontSize: 54, fontWeight: 700, marginTop: 24, textAlign: "center" }}>{`de ${nombre}`}</div>
            {ultimo && (
              <div style={{ display: "flex", fontSize: 44, color: GRIS, marginTop: 16 }}>{`${ultimo.playerName} ${minuto(ultimo.minute)}`}</div>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 110 }}>
            <Equipo nombre={m.homeName} src={local} size={200} />
            <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: 130 }}>{`${m.homeGoals ?? 0}-${m.awayGoals ?? 0}`}</div>
            <Equipo nombre={m.awayName} src={visita} size={200} />
          </div>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 34, color: GRIS, marginTop: 64, textAlign: "center" }}>{comp}</div>
        </Marco>,
      );
    }

    // Resultado final
    const lista = (equipoId: number) =>
      goles
        .filter((g) => g.teamId === equipoId)
        .map((g) => `${g.playerName} ${minuto(g.minute)}${g.kind === "penalty" ? " (p)" : ""}`)
        .slice(0, 6);
    const golesLocal = lista(m.homeTeamId);
    const golesVisita = lista(m.awayTeamId);
    return responder(
      formato,
      <Marco formato={formato} etiqueta="FINAL">
        <div style={{ display: "flex", justifyContent: "center", fontSize: 36, color: GRIS, marginBottom: 56, textAlign: "center" }}>{comp}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Equipo nombre={m.homeName} src={local} size={220} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: 150 }}>{`${m.homeGoals ?? 0}-${m.awayGoals ?? 0}`}</div>
            {m.penalties && <div style={{ display: "flex", fontSize: 34, color: VERDE }}>{`Penales ${m.penalties.replace(/\s/g, "")}`}</div>}
          </div>
          <Equipo nombre={m.awayName} src={visita} size={220} />
        </div>
        {(golesLocal.length > 0 || golesVisita.length > 0) && (
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 64, background: TARJETA, borderRadius: 28, padding: "32px 40px" }}>
            <div style={{ display: "flex", flexDirection: "column", width: 420, fontSize: 32, color: GRIS }}>
              {golesLocal.map((g, i) => (
                <div key={i} style={{ display: "flex" }}>{`• ${g}`}</div>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", width: 420, fontSize: 32, color: GRIS, alignItems: "flex-end" }}>
              {golesVisita.map((g, i) => (
                <div key={i} style={{ display: "flex" }}>{`${g} •`}</div>
              ))}
            </div>
          </div>
        )}
      </Marco>,
    );
  }

  if (tipo === "campeon") {
    const t = await teamById(n);
    if (!t) return new Response("no encontrado", { status: 404 });
    const titulo = url.searchParams.get("t") ?? "";
    const competicion = url.searchParams.get("c") ?? "";
    return responder(
      formato,
      <Marco formato={formato} etiqueta="CAMPEÓN">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <Escudo src={await escudo(t.logoUrl)} nombre={t.name} size={340} />
          <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: 120, color: VERDE, marginTop: 56, lineHeight: 1 }}>¡CAMPEÓN!</div>
          <div style={{ display: "flex", fontSize: 70, fontWeight: 700, marginTop: 28, textAlign: "center" }}>{t.name}</div>
          <div style={{ display: "flex", fontSize: 42, color: GRIS, marginTop: 20, textAlign: "center" }}>{[competicion, titulo].filter(Boolean).join(" · ")}</div>
        </div>
      </Marco>,
    );
  }

  if (tipo === "promo") {
    const p = PROMOS[((n % PROMOS.length) + PROMOS.length) % PROMOS.length];
    return responder(
      formato,
      <Marco formato={formato} etiqueta={p.etiqueta}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", width: 120, height: 12, background: VERDE, borderRadius: 6 }} />
          <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: 92, lineHeight: 1.05, marginTop: 32 }}>{p.titulo}</div>
          <div style={{ display: "flex", fontSize: 44, color: GRIS, marginTop: 36, lineHeight: 1.3 }}>{p.texto}</div>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 64,
              background: VERDE,
              color: "#0D1117",
              fontWeight: 700,
              fontSize: 44,
              padding: "22px 44px",
              borderRadius: 999,
            }}
          >
            {p.boton}
          </div>
        </div>
      </Marco>,
    );
  }

  return new Response("no encontrado", { status: 404 });
}
