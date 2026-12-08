import { Card, CompetitionList, PageTitle } from "@/components/ui";
import { listCompetitions } from "@/lib/queries";

export const metadata = { title: "Ligas y competiciones" };
export const revalidate = 3600;

export default async function Page() {
  const comps = await listCompetitions();
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Ligas y competiciones</PageTitle>
      <Card><CompetitionList items={comps} /></Card>
    </div>
  );
}
