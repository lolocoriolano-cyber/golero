import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const COMUN = { connectionLimit: 5, waitForConnections: true, enableKeepAlive: true, timezone: "Z" } as const;

/**
 * Hostinger deja la base en DB_HOST/DB_USER/... con host "localhost".
 * Desde Node hay que usar 127.0.0.1: localhost puede resolver a IPv6 (::1)
 * y el usuario de la base no tiene permiso para esa dirección.
 */
function createPool() {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DATABASE_URL } = process.env;

  if (DB_HOST && DB_NAME && DB_USER) {
    return mysql.createPool({
      ...COMUN,
      host: DB_HOST === "localhost" ? "127.0.0.1" : DB_HOST,
      port: Number(DB_PORT) || 3306,
      database: DB_NAME,
      user: DB_USER,
      password: DB_PASSWORD ?? "",
    });
  }

  if (!DATABASE_URL) throw new Error("Falta DATABASE_URL (o DB_HOST, DB_NAME y DB_USER)");
  return mysql.createPool({ ...COMUN, uri: DATABASE_URL.replace("@localhost:", "@127.0.0.1:") });
}

const globalForDb = globalThis as unknown as { pool?: mysql.Pool };
const pool = globalForDb.pool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle(pool, { schema, mode: "default" });
export { schema, pool };
