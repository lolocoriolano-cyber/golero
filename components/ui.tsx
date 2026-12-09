import { ImagenSegura } from "@/components/Imagen";
import Link from "next/link";
import { estado } from "@/lib/traducir";
import type { MatchRow, StandingView } from "@/lib/queries";

/** La audiencia principal está en Argentina, así que los horarios van en esa zona. */
export const TZ = "America/Argentina/Buenos_Aires";

// Reloj de 24 horas: "21:30" entra en una línea angosta, "09:30 p. m." no.
const horaFmt = new Intl.DateTimeFormat("es-AR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TZ,
});
const fechaFmt = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", timeZone: TZ });
const fechaHoraFmt = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TZ,
});

/**
 * Escudo del equipo. Las imágenes vienen de la API y las carga el navegador
 * del visitante; si falta o falla, queda el círculo de relleno.
 */
/** Logo de una competición: sobre fondo blanco, porque muchos están pensados para fondo claro. */
export function LogoCompeticion({ src, alt = "", size = 20, title }: { src: string | null | undefined; alt?: string; size?: number; title?: string }) {
  if (!src) return <Escudo src={null} alt={alt} size={size} />;
  return <ImagenSegura src={src} alt={alt} title={title} size={size} className="rounded-[5px] bg-white p-[2px]" />;
}

export function Escudo({ src, alt, size = 18 }: { src: string | null; alt: string; size?: number }) {
  if (!src) {
    return (
      <span
        aria-hidden="true"
        className="inline-block shrink-0 rounded-full border border-dashed border-mut"
        style={{ width: size, height: size }}
      />
    );
  }
  return <ImagenSegura src={src} size={size} className="rounded-full" />;
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="font-display text-2xl font-bold md:text-[28px]">{children}</h1>;
}

export function Card({
  title,
  href,
  logo,
  children,
}: {
  title?: string;
  href?: string;
  /** Logo chico al lado del título (el de la competición). */
  logo?: string | null;
  children: React.ReactNode;
}) {
  const contenido = (
    <span className="inline-flex items-center gap-2">
      {logo !== undefined && <LogoCompeticion src={logo || null} size={20} />}
      {title}
    </span>
  );
  return (
    <section className="rounded-[14px] border border-line bg-card">
      {title && (
        <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">
          {href ? (
            <Link href={href} className="hover:text-acc">
              {contenido}
            </Link>
          ) : (
            contenido
          )}
        </h2>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function NoData({ children = "Todavía no hay datos cargados para esta sección." }: { children?: React.ReactNode }) {
  return (
    <p className="text-sm leading-relaxed text-mut">
      <strong className="font-semibold text-ink">Dato no disponible.</strong> {children}
    </p>
  );
}

export function UpdatedAt({ at }: { at: Date | null | undefined }) {
  if (!at) return null;
  return (
    <p className="text-xs text-mut">
      Actualizado el <time dateTime={at.toISOString()}>{fechaHoraFmt.format(at)}</time> (hora de Argentina)
    </p>
  );
}

/** El estado se muestra tal como lo informa la fuente; nunca se deduce. */
function Estado({ m }: { m: MatchRow }) {
  if (m.status === "live") {
    return (
      <span className="font-semibold text-[color:var(--live,#FF8A7A)]">
        {m.clock ? `${m.clock}'` : (estado(m.statusText) ?? "En juego")}
      </span>
    );
  }
  if (m.status === "finished") return <span className="text-mut">Final</span>;
  if (m.status === "postponed") return <span className="text-mut">{estado(m.statusText) ?? "Suspendido"}</span>;
  if (m.status === "scheduled") return <span className="text-mut">{horaFmt.format(m.kickoffAt)}</span>;
  return <span className="text-mut">{estado(m.statusText) ?? "Sin dato"}</span>;
}

function Marcador({ v }: { v: number | null }) {
  return <span className="tabular-nums">{v === null ? "–" : v}</span>;
}

export function MatchRowView({ m, conFecha = false }: { m: MatchRow; conFecha?: boolean }) {
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)_28px] items-center gap-3 border-b border-line py-3 last:border-0">
      <div className="flex flex-col items-start gap-1 text-xs font-medium">
        {m.competitionLogo && (
          <LogoCompeticion src={m.competitionLogo} alt={m.competitionName} title={m.competitionName} size={18} />
        )}
        <div>
          {conFecha && <span className="mr-1 text-mut">{fechaFmt.format(m.kickoffAt)}</span>}
          <Estado m={m} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Link href={`/equipos/${m.homeTeamId}`} className="flex min-w-0 items-center gap-2 hover:text-acc">
          <Escudo src={m.homeLogo} alt={m.homeName} />
          <span className="truncate">{m.homeName}</span>
        </Link>
        <Link href={`/equipos/${m.awayTeamId}`} className="flex min-w-0 items-center gap-2 hover:text-acc">
          <Escudo src={m.awayLogo} alt={m.awayName} />
          <span className="truncate">{m.awayName}</span>
        </Link>
      </div>
      <Link
        href={`/partidos/${m.id}`}
        aria-label={`Detalle de ${m.homeName} contra ${m.awayName}`}
        className="flex flex-col gap-1.5 text-right font-semibold hover:text-acc"
      >
        <Marcador v={m.homeGoals} />
        <Marcador v={m.awayGoals} />
      </Link>
    </div>
  );
}

/** Partidos agrupados por competición, en el orden en que vinieron. */
export function MatchGroups({ rows, conFecha = false }: { rows: MatchRow[]; conFecha?: boolean }) {
  if (rows.length === 0) return <Card><NoData /></Card>;

  const grupos = new Map<number, { name: string; slug: string; logo: string | null; items: MatchRow[] }>();
  for (const m of rows) {
    const g = grupos.get(m.competitionId) ?? { name: m.competitionName, slug: m.competitionSlug, logo: m.competitionLogo, items: [] };
    g.items.push(m);
    grupos.set(m.competitionId, g);
  }

  return (
    <div className="flex flex-col gap-4">
      {[...grupos.values()].map((g) => (
        <Card key={g.slug} title={g.name} href={`/ligas/${g.slug}`} logo={g.logo}>
          {g.items.map((m) => (
            <MatchRowView key={m.id} m={m} conFecha={conFecha} />
          ))}
        </Card>
      ))}
    </div>
  );
}

/** Qué significa cada color de la tabla, debajo de ella. */
function Referencias({ filas }: { filas: StandingView[] }) {
  const vistas = new Map<string, string>();
  for (const f of filas) if (f.zonaColor && f.zonaTexto && !vistas.has(f.zonaTexto)) vistas.set(f.zonaTexto, f.zonaColor);
  if (vistas.size === 0) return null;
  return (
    <ul className="mt-3 flex flex-col gap-1.5 text-xs text-mut">
      {[...vistas.entries()].map(([texto, color]) => (
        <li key={texto} className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
          {texto}
        </li>
      ))}
    </ul>
  );
}

export function StandingsTable({ rows, compacta = false }: { rows: StandingView[]; compacta?: boolean }) {
  if (rows.length === 0) return <NoData />;

  const grupos = new Map<string, StandingView[]>();
  for (const r of rows) grupos.set(r.groupName, [...(grupos.get(r.groupName) ?? []), r]);

  return (
    <div className="flex flex-col gap-4">
      {[...grupos.entries()].map(([nombre, filas]) => (
        <div key={nombre || "general"} className="min-w-0">
          {nombre && <h3 className="mb-2 text-sm font-semibold">{nombre}</h3>}
          {/* En pantallas angostas se ocultan las columnas secundarias para que
              el nombre del equipo entre entero, en lugar de recortarlo. */}
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="text-left text-xs text-mut">
                <th scope="col" className="w-7 py-1 font-medium">#</th>
                <th scope="col" className="py-1 font-medium">Equipo</th>
                <th scope="col" className="w-9 py-1 text-right font-medium">PJ</th>
                {!compacta && (
                  <>
                    <th scope="col" className="hidden w-9 py-1 text-right font-medium sm:table-cell">G</th>
                    <th scope="col" className="hidden w-9 py-1 text-right font-medium sm:table-cell">E</th>
                    <th scope="col" className="hidden w-9 py-1 text-right font-medium sm:table-cell">P</th>
                    <th scope="col" className="hidden w-14 py-1 text-right font-medium md:table-cell">GF:GC</th>
                  </>
                )}
                <th scope="col" className="w-10 py-1 text-right font-medium">DG</th>
                <th scope="col" className="w-10 py-1 text-right font-medium">Pts</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((r) => (
                <tr key={r.teamId} className="border-t border-line">
                  <td className="py-2 tabular-nums">
                    {r.zonaColor ? (
                      <span
                        title={r.zonaTexto}
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs font-semibold text-white"
                        style={{ backgroundColor: r.zonaColor }}
                      >
                        {r.position}
                      </span>
                    ) : (
                      <span className="text-mut">{r.position}</span>
                    )}
                  </td>
                  <td className="py-2 pr-2">
                    <Link href={`/equipos/${r.teamId}`} className="flex min-w-0 items-center gap-2 hover:text-acc">
                      <Escudo src={r.teamLogo} alt={r.teamName} size={16} />
                      <span className="truncate">{r.teamName}</span>
                    </Link>
                  </td>
                  <td className="py-2 text-right tabular-nums">{r.played}</td>
                  {!compacta && (
                    <>
                      <td className="hidden py-2 text-right tabular-nums sm:table-cell">{r.wins}</td>
                      <td className="hidden py-2 text-right tabular-nums sm:table-cell">{r.draws}</td>
                      <td className="hidden py-2 text-right tabular-nums sm:table-cell">{r.losses}</td>
                      <td className="hidden py-2 text-right tabular-nums md:table-cell">
                        {r.goalsFor}:{r.goalsAgainst}
                      </td>
                    </>
                  )}
                  <td className="py-2 text-right tabular-nums">{r.goalsFor - r.goalsAgainst}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Referencias filas={filas} />
        </div>
      ))}
    </div>
  );
}

export function CompetitionList({ items }: { items: Array<{ slug: string; name: string; logoUrl?: string | null }> }) {
  if (items.length === 0) return <NoData>Las competiciones se cargan en la primera sincronización.</NoData>;
  return (
    <ul>
      {items.map((c) => (
        <li key={c.slug}>
          <Link href={`/ligas/${c.slug}`} className="flex items-center gap-2 py-2.5 text-sm hover:text-acc">
            <LogoCompeticion src={c.logoUrl || null} size={20} />
            <span className="min-w-0 truncate">{c.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SimplePage({ title, blocks, nota }: { title: string; blocks: string[]; nota?: string }) {
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{title}</PageTitle>
      {nota && <p className="text-sm text-mut">{nota}</p>}
      {blocks.map((b) => (
        <Card key={b} title={b}>
          <NoData />
        </Card>
      ))}
    </div>
  );
}
