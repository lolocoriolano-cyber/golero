import { MatchGroups, PageTitle, UpdatedAt } from "@/components/ui";
import { finishedMatches, lastSync } from "@/lib/queries";

export const metadata = { title: "Resultados" };
export const revalidate = 120;

export default async function Page() {
  const [rows, sync] = await Promise.all([finishedMatches(), lastSync()]);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Resultados</PageTitle>
      <UpdatedAt at={sync?.startedAt} />
      <MatchGroups rows={rows} conFecha />
    </div>
  );
}
