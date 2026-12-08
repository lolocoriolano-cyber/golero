import { SimplePage } from "@/components/ui";

export const metadata = { title: "Noticias" };

export default function Page() {
  return <SimplePage nota={"Las noticias son un servicio aparte de los datos de partidos; se definen más adelante."} title="Noticias" blocks={["Últimos titulares"]} />;
}
