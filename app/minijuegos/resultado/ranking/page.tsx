import { PaginaRanking } from "@/components/juegos/PaginaRanking";
import { JUEGO } from "@/lib/juegos/reglas";

export const metadata = { title: "Ranking · Adiviná el resultado" };
export const dynamic = "force-dynamic";

export default function Page() {
  return <PaginaRanking juego={JUEGO} nombre="Adiviná el resultado" volverA="/minijuegos/resultado" />;
}
