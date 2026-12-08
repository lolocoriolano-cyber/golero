import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  // En Hostinger la base corre en el mismo servidor: 127.0.0.1, nunca localhost
  // (localhost puede resolver a IPv6 y el usuario de la base no tiene ese permiso).
  return mysql.createPool({
    uri: url,
    connectionLimit: 5,
    waitForConnections: true,
    enableKeepAlive: true,
timezone: "Z",
  });
}

const globalForDb = globalThis as unknown as { pool?: mysql.Pool };
const pool = globalForDb.pool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle(pool, { schema, mode: "default" });
export { schema, pool };
