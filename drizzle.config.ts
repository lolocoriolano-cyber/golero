import type { Config } from "drizzle-kit";

/**
 * Solo para desarrollo: genera el SQL de las migraciones.
 * En Hostinger las migraciones se aplican con `npm run db:migrate`,
 * que lee los .sql ya generados y no necesita drizzle-kit.
 */
export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
} satisfies Config;
