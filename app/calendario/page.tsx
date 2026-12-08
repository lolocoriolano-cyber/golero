import { MatchGroups, PageTitle, UpdatedAt } from "@/components/ui";
import { lastSync, upcomingMatches } from "@/lib/queries";

export const metadata = { title: "Calendario" };
export const revalidate = 300;

export default async function Page() {
  const [rows, sync] = await Promise.all([upcomingMatches(), lastSync()]);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Próximos partidos</PageTitle>
      <UpdatedAt at={sync?.startedAt} />
      <MatchGroups rows={rows} conFecha />
    </div>
  );
}
