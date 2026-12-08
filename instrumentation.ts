/**
 * Se ejecuta una vez cada vez que arranca el servidor (no al compilar).
 * Deja la base al día sin que nadie tenga que llamar a /api/migrate después de
 * cada actualización, y aplica los regalos únicos pendientes. Si algo falla
 * solo se anota en el registro: el sitio arranca igual.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL) return;
  try {
    const { aplicarMigraciones } = await import("@/lib/db/migrar");
    const { aplicarRegalos } = await import("@/lib/cuentas/regalos");
    const migraciones = await aplicarMigraciones();
    const regalos = await aplicarRegalos();
    console.log("[arranque] migraciones:", JSON.stringify(migraciones), "regalos:", JSON.stringify(regalos));
  } catch (e) {
    console.error("[arranque] no se pudo actualizar la base:", e instanceof Error ? e.message : e);
  }
}
