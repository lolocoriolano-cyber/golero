import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { sections } from "@/lib/site";

export const metadata = { title: "Más secciones" };

export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Todas las secciones</PageTitle>
      <Card>
        <ul>{sections.map((s) => <li key={s.href}><Link href={s.href} className="block py-3 hover:text-acc">{s.label}</Link></li>)}</ul>
      </Card>
      <Card title="Mi cuenta">
        <ul>
          <li><Link href="/cuenta" className="block py-3 hover:text-acc">Mis fichas y mis datos</Link></li>
          <li><Link href="/favoritos" className="block py-3 hover:text-acc">Mis favoritos</Link></li>
          <li><Link href="/misiones" className="block py-3 hover:text-acc">Misiones: ganá fichas</Link></li>
          <li><Link href="/amigos" className="block py-3 hover:text-acc">Amigos y desafíos</Link></li>
          <li><Link href="/registro" className="block py-3 hover:text-acc">Crear una cuenta</Link></li>
        </ul>
      </Card>
      <Card title="Golero">
        <ul>
          <li><Link href="/censo" className="block py-3 hover:text-acc">Censo de hinchas</Link></li>
          <li><Link href="/privacidad" className="block py-3 hover:text-acc">Política de privacidad</Link></li>
        </ul>
      </Card>
    </div>
  );
}
