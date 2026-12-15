import { RankingJugadores } from "@/components/Estadisticas";
import { metadatos } from "@/lib/seo";
import { PageTitle } from "@/components/ui";
import { topScorers } from "@/lib/queries";

export const metadata = metadatos({
  titulo: "Jugadores de fútbol: goleadores y perfiles",
  descripcion: "Buscá cualquier jugador y mirá su perfil: club, edad, carrera y títulos. Además, los máximos goleadores de todas las ligas.",
  ruta: "/jugadores",
});
export const revalidate = 600;

export default async function Page() {
  const goleadores = await topScorers(30);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Jugadores</PageTitle>
      <form action="/buscar" role="search" className="max-w-[480px]">
        <input
          name="q"
          type="search"
          aria-label="Buscar un jugador"
          placeholder="Buscar un jugador por nombre"
          className="h-11 w-full rounded-[10px] border border-line bg-card px-4 text-base md:text-sm"
        />
      </form>
      <p className="text-sm text-mut">Al buscar un jugador vas al perfil de su club, con el plantel completo. Abajo, los máximos goleadores de todas las ligas cargadas.</p>
      <RankingJugadores
        titulo="Goleadores de todas las ligas"
        filas={goleadores}
        unidad="goles"
        vacio="Los goleadores se calculan con los goles de cada partido, que se van cargando de a poco."
      />
    </div>
  );
}
