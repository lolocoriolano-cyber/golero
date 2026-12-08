import { redirect } from "next/navigation";

/** «Adiviná el resultado» se retiró: se vuelve al listado de minijuegos. */
export default function Page() {
  redirect("/minijuegos");
}
