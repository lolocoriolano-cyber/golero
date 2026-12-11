import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";

export const metadata = { title: "Política de privacidad" };

const ACTUALIZADA = "8 de diciembre de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Card title={titulo}>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-mut [&_strong]:font-semibold [&_strong]:text-ink">{children}</div>
    </Card>
  );
}

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4">
      <div>
        <PageTitle>Política de privacidad</PageTitle>
        <p className="text-sm text-mut">Última actualización: {ACTUALIZADA}</p>
      </div>

      <Seccion titulo="Quiénes somos">
        <p>
          Golero (golero.net) es un sitio informativo de fútbol: partidos, resultados, tablas, estadísticas y
          minijuegos. Esta página explica qué datos guardamos, para qué y qué podés hacer con ellos.
        </p>
      </Seccion>

      <Seccion titulo="Si solo navegás">
        <p>
          No necesitás cuenta para ver partidos, tablas ni estadísticas. No te pedimos datos personales. Tu elección
          de tema claro u oscuro se guarda en tu propio navegador.
        </p>
        <p className="mt-2">
          Para saber cuánta gente visita la página y cuántos están conectados, tu navegador guarda un número al azar
          y nos avisa qué página estás viendo mientras la tenés abierta. No guardamos tu IP ni nada que te identifique.
        </p>
      </Seccion>

      <Seccion titulo="Si creás una cuenta">
        <p>Guardamos:</p>
        <ul className="list-disc pl-5">
          <li>
            <strong>Tu correo</strong>, para que puedas ingresar.
          </li>
          <li>
            <strong>Tu contraseña cifrada</strong>: nunca la guardamos tal cual, solo un resultado del que no se puede
            recuperar.
          </li>
          <li>
            <strong>El nombre para mostrar</strong>, si elegís uno. Es lo que se ve en los rankings de los minijuegos.
          </li>
          <li>
            <strong>Tu equipo</strong>, para el censo de hinchas. En el censo solo publicamos totales por equipo, nunca
            quién eligió qué. Si además elegís un usuario, tu equipo se ve en tu perfil público (ver más abajo).
          </li>
          <li>
            <strong>Tu usuario, tus amigos y tus desafíos</strong>, si elegís un usuario para jugar con otras personas.
          </li>
          <li>
            <strong>Tus fichas, jugadas y puntajes</strong> de los minijuegos.
          </li>
        </ul>
        <p>
          Usamos una <strong>cookie de sesión</strong> para mantenerte conectado. Es necesaria para que la cuenta
          funcione y no sirve para seguirte en otros sitios.
        </p>
        <p>No vendemos ni compartimos tus datos con nadie.</p>
      </Seccion>

      <Seccion titulo="Usuario, perfil público y amigos">
        <p>
          Elegir un usuario es <strong>opcional</strong>. Mientras no lo elijas, no tenés perfil público ni podés ser
          encontrado por otras personas.
        </p>
        <p>
          Si lo elegís, cualquiera que conozca tu usuario puede ver tu perfil: <strong>tu usuario, el equipo del que
          sos hincha, desde cuándo estás en Golero, tus puntajes en los minijuegos y tus últimos desafíos</strong>. No
          se muestra tu correo ni tu nombre para mostrar. Los perfiles no aparecen en buscadores.
        </p>
        <p>
          Solo tus amigos (los que aceptaron tu solicitud) pueden desafiarte. Podés quitar a un amigo o cambiar tu
          usuario cuando quieras, y si borrás tu cuenta se borran también tus amistades y tus desafíos.
        </p>
      </Seccion>

      <Seccion titulo="Publicidad (Google AdSense)">
        <p>
          Golero muestra anuncios de <strong>Google AdSense</strong>. Google y sus socios pueden usar cookies para
          mostrar anuncios según tus visitas a este y otros sitios. Podés desactivar los anuncios personalizados en la{" "}
          <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="text-acc hover:underline">
            configuración de anuncios de Google
          </a>
          , y leer cómo usa Google esos datos en{" "}
          <a
            href="https://policies.google.com/technologies/partner-sites"
            target="_blank"
            rel="noopener noreferrer"
            className="text-acc hover:underline"
          >
            sus políticas
          </a>
          .
        </p>
      </Seccion>

      <Seccion titulo="De dónde salen los datos de fútbol">
        <p>
          Partidos, resultados, tablas, formaciones, estadios y estadísticas vienen de la API de{" "}
          <strong>Highlightly</strong>. La fecha de fundación de los clubes y la inauguración de los estadios vienen de{" "}
          <strong>Wikidata</strong>, y la descripción de cada club es el resumen de su artículo de <strong>Wikipedia</strong> (licencia CC BY-SA 4.0). No inventamos datos: si algo no está en esas fuentes, no lo mostramos.
        </p>
      </Seccion>

      <Seccion titulo="Tus derechos">
        <p>
          Podés cambiar tu nombre y tu equipo cuando quieras desde{" "}
          <Link href="/cuenta" className="text-acc hover:underline">
            Mi cuenta
          </Link>
          . Ahí mismo podés <strong>borrar tu cuenta</strong>: se eliminan tu correo, tu contraseña, tus jugadas y tus
          puntajes, y no se puede deshacer.
        </p>
        <p>
          En Argentina, la Ley 25.326 de Protección de Datos Personales te da derecho a acceder a tus datos,
          rectificarlos y pedir que se borren. La Agencia de Acceso a la Información Pública es el organismo de control.
        </p>
      </Seccion>

      <Seccion titulo="Cambios">
        <p>Si cambiamos esta política, lo vas a ver en esta página con la fecha de actualización.</p>
      </Seccion>
    </div>
  );
}
