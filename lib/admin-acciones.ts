"use server";

/** Acciones del panel. Cada una vuelve a comprobar que quien la pide es administrador. */
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { adminActual } from "@/lib/admin";
import { acreditarFichasTx } from "@/lib/cuentas/usuarios";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { actualizarNoticias } from "@/lib/noticias";
import { repartoActual, TAREAS, type Tarea } from "@/lib/planificador";
import { correr } from "@/lib/tareas";

export type EstadoAdmin = { error?: string; aviso?: string };

const texto = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

export async function accionFichas(_p: EstadoAdmin, datos: FormData): Promise<EstadoAdmin> {
  if (!(await adminActual())) return { error: "No autorizado." };
  const id = Number(texto(datos.get("id")));
  const cantidad = Number(texto(datos.get("cantidad")));
  if (!Number.isInteger(id) || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1000) {
    return { error: "Cantidad entre 1 y 1000." };
  }
  try {
    const saldo = await db.transaction((tx) => acreditarFichasTx(tx, id, cantidad));
    const u = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
    revalidatePath("/admin");
    return { aviso: `Listo: +${cantidad} fichas a ${u[0]?.email ?? `la cuenta ${id}`}. Ahora tiene ${saldo}.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo." };
  }
}

export async function accionTarea(_p: EstadoAdmin, datos: FormData): Promise<EstadoAdmin> {
  if (!(await adminActual())) return { error: "No autorizado." };
  const tarea = texto(datos.get("tarea"));
  try {
    if (tarea === "noticias") {
      const r = await actualizarNoticias(true);
      revalidatePath("/noticias");
      return { aviso: `Noticias: ${JSON.stringify(r)}` };
    }
    if (!TAREAS.includes(tarea as Tarea)) return { error: "Tarea desconocida." };
    const { grande } = await repartoActual();
    const r = await correr(tarea as Tarea, grande);
    revalidatePath("/admin");
    return { aviso: `${tarea}: ${JSON.stringify(r).slice(0, 600)}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falló la tarea." };
  }
}

export async function accionInstagramPrueba(_p: EstadoAdmin): Promise<EstadoAdmin> {
  if (!(await adminActual())) return { error: "No autorizado." };
  const { publicarPrueba } = await import("@/lib/instagram/publicar");
  const r = await publicarPrueba();
  revalidatePath("/admin");
  return r.ok ? { aviso: r.mensaje } : { error: r.mensaje };
}
