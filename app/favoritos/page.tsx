import { Card, PageTitle } from "@/components/ui";

export const metadata = { title: "Mis favoritos" };

export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Mis favoritos</PageTitle>
      <Card><p className="text-sm text-mut">Vas a poder guardar equipos y jugadores en una próxima etapa.</p></Card>
    </div>
  );
}
