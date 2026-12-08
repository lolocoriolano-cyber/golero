/**
 * Solo para desarrollo: genera el SQL de las migraciones.
 * En producción las migraciones se aplican desde /api/migrate, que las lee
 * de lib/db/migraciones.ts, así que drizzle-kit no se instala en el servidor.
 *
 * Sin `import type { Config } from "drizzle-kit"` a propósito: ese import
 * haría fallar la revisión de tipos del build, donde drizzle-kit no existe.
 */
export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
};
