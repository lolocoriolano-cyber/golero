import { SimplePage } from "@/components/ui";

export const metadata = { title: "Estadísticas" };

export default function Page() {
  return <SimplePage title="Estadísticas" blocks={["Goleadores", "Asistencias", "Estadísticas por equipo"]} />;
}
