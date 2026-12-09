import type { Titular } from "@/lib/noticias";
import { TZ } from "@/components/ui";

const hora = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const dia = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const claveDia = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });

function hace(fecha: Date): string {
  const min = Math.max(0, Math.round((Date.now() - fecha.getTime()) / 60000));
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `${dia.format(fecha)} · ${hora.format(fecha)}`;
}

/** Un titular: enlaza a la nota en el diario. */
export function FilaNoticia({ n }: { n: Titular }) {
  return (
    <li className="border-b border-line last:border-0">
      <a href={n.link} target="_blank" rel="noopener noreferrer" className="block py-3 hover:text-acc">
        <span className="text-sm font-medium leading-snug">{n.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-mut">
          <span className="font-semibold">{n.source}</span>
          <span>{hace(n.publishedAt)}</span>
          {n.fichaje && <span className="rounded-full border border-acc px-2 py-0.5 text-[10px] font-semibold text-acc">Fichajes</span>}
        </span>
      </a>
    </li>
  );
}

/** Titulares agrupados por día (hora argentina). */
export function NoticiasPorDia({ notas }: { notas: Titular[] }) {
  const dias = new Map<string, { fecha: Date; notas: Titular[] }>();
  for (const n of notas) {
    const k = claveDia.format(n.publishedAt);
    if (!dias.has(k)) dias.set(k, { fecha: n.publishedAt, notas: [] });
    dias.get(k)!.notas.push(n);
  }
  const hoy = claveDia.format(new Date());
  return (
    <div className="flex flex-col gap-6">
      {[...dias.entries()].map(([k, d]) => {
        const texto = dia.format(d.fecha);
        return (
          <section key={k} className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold">
              {k === hoy ? "Hoy" : texto.charAt(0).toUpperCase() + texto.slice(1)}
            </h2>
            <ul className="rounded-[14px] border border-line bg-card px-4">
              {d.notas.map((n) => (
                <FilaNoticia key={n.id} n={n} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
