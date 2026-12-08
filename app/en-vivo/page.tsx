import { MatchGroups, PageTitle, UpdatedAt } from "@/components/ui";
import { lastSync, liveMatches } from "@/lib/queries";

export const metadata = { title: "Partidos en vivo" };
export const revalidate = 30;

export default async function Page() {
  const [rows, sync] = await Promise.all([liveMatches(), lastSync()]);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Partidos en vivo</PageTitle>
      <UpdatedAt at={sync?.startedAt} />
      {rows.length === 0 && <p className="text-sm text-mut">En este momento no hay partidos en juego en las competiciones que seguimos.</p>}
      <MatchGroups rows={rows} />
    </div>
  );
}
