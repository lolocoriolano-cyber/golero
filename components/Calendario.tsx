import Link from "next/link";
import { Card, MatchRowView, NoData, TZ } from "@/components/ui";
import type { MatchRow } from "@/lib/queries";
import { ronda } from "@/lib/traducir";

const diaFmt = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const claveDia = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });

function tituloDia(fecha: Date): string {
  const hoy = claveDia.format(new Date());
  const manana = claveDia.format(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const k = claveDia.format(fecha);
  const texto = diaFmt.format(fecha);
  const lindo = texto.charAt(0).toUpperCase() + texto.slice(1);
  if (k === hoy) return `Hoy · ${lindo}`;
  if (k === manana) return `Mañana · ${lindo}`;
  return lindo;
}

/**
 * Partidos agrupados por día (hora argentina) y, dentro de cada día, por
 * competición con su fecha o ronda.
 */
export function CalendarioPorDia({
  rows,
  mostrarCompeticion = true,
  vacio = "No hay partidos programados en los próximos días.",
}: {
  rows: MatchRow[];
  mostrarCompeticion?: boolean;
  vacio?: string;
}) {
  if (rows.length === 0) {
    return (
      <Card>
        <NoData>{vacio}</NoData>
      </Card>
    );
  }

  const dias = new Map<string, { fecha: Date; grupos: Map<string, { titulo: string; slug: string; items: MatchRow[] }> }>();
  for (const m of rows) {
    const k = claveDia.format(m.kickoffAt);
    if (!dias.has(k)) dias.set(k, { fecha: m.kickoffAt, grupos: new Map() });
    const d = dias.get(k)!;
    const r = ronda(m.round);
    const gk = `${m.competitionId}|${r ?? ""}`;
    const titulo = mostrarCompeticion ? [m.competitionName, r].filter(Boolean).join(" · ") : (r ?? m.competitionName);
    if (!d.grupos.has(gk)) d.grupos.set(gk, { titulo, slug: m.competitionSlug, items: [] });
    d.grupos.get(gk)!.items.push(m);
  }

  return (
    <div className="flex flex-col gap-6">
      {[...dias.entries()].map(([k, d]) => (
        <section key={k} className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold">{tituloDia(d.fecha)}</h2>
          {[...d.grupos.entries()].map(([gk, g]) => (
            <Card key={gk} title={g.titulo} href={mostrarCompeticion ? `/ligas/${g.slug}` : undefined}>
              {g.items.map((m) => (
                <MatchRowView key={m.id} m={m} />
              ))}
            </Card>
          ))}
        </section>
      ))}
    </div>
  );
}

export function FiltroLigas({
  ligas,
  actual,
  base,
}: {
  ligas: Array<{ slug: string; name: string }>;
  actual?: string;
  base: string;
}) {
  const clase = (activa: boolean) =>
    `flex h-9 items-center rounded-full border px-4 text-sm font-medium ${
      activa ? "border-acc bg-acc text-bg" : "border-line text-mut hover:text-ink"
    }`;
  return (
    <nav aria-label="Competiciones" className="-mx-4 overflow-x-auto px-4 pb-1">
      <ul className="flex min-w-max gap-2">
        <li>
          <Link href={base} aria-current={!actual ? "page" : undefined} className={clase(!actual)}>
            Todas
          </Link>
        </li>
        {ligas.map((l) => (
          <li key={l.slug}>
            <Link href={`${base}/${l.slug}`} aria-current={l.slug === actual ? "page" : undefined} className={clase(l.slug === actual)}>
              {l.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
