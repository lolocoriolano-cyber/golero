import { notFound } from "next/navigation";
import { PaginaRanking } from "@/components/juegos/PaginaRanking";
import { juegoOpciones } from "@/lib/juegos/opciones-reglas";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ juego: string }> };

export async function generateMetadata({ params }: Props) {
  const def = juegoOpciones((await params).juego);
  return { title: def ? `Ranking · ${def.nombre}` : "Ranking" };
}

export default async function Page({ params }: Props) {
  const { juego } = await params;
  const def = juegoOpciones(juego);
  if (!def) notFound();
  return <PaginaRanking juego={def.id} nombre={def.nombre} volverA={`/minijuegos/${def.id}`} />;
}
