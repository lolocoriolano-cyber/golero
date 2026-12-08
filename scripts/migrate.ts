/**
 * Aplica los .sql de ./drizzle en orden y anota cada uno en _migraciones.
 * No usa drizzle-kit, así que corre en Hostinger sin dependencias de desarrollo.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import mysql from "mysql2/promise";

const dir = join(process.cwd(), "drizzle");

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  const cx = await mysql.createConnection({ uri: url, multipleStatements: true });

  await cx.query(
    "CREATE TABLE IF NOT EXISTS _migraciones (nombre VARCHAR(255) PRIMARY KEY, aplicada_el DATETIME NOT NULL)",
  );
  const [rows] = await cx.query<mysql.RowDataPacket[]>("SELECT nombre FROM _migraciones");
  const hechas = new Set(rows.map((r) => r.nombre as string));

  const archivos = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  let nuevas = 0;

  for (const archivo of archivos) {
    if (hechas.has(archivo)) continue;
    const sql = readFileSync(join(dir, archivo), "utf8");
    const sentencias = sql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const s of sentencias) await cx.query(s);
    await cx.query("INSERT INTO _migraciones (nombre, aplicada_el) VALUES (?, NOW())", [archivo]);
    console.log(`aplicada: ${archivo}`);
    nuevas++;
  }

  console.log(nuevas === 0 ? "sin migraciones nuevas" : `${nuevas} migracion(es) aplicadas`);
  await cx.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
