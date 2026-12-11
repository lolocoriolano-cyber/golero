import { redirect } from "next/navigation";

// Quedaron solo cuatro minijuegos (Picadito, Fantasy, Carrera y Adiviná el
// resultado): los de preguntas con opciones ya no se juegan y vuelven al menú.
export default function Page() {
  redirect("/minijuegos");
}
