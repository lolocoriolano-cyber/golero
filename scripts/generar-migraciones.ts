/**
 * Convierte los .sql de ./drizzle en un módulo TypeScript.
 * Así las migraciones viajan dentro del build y no dependen de que el
 * servidor copie archivos sueltos.
 *
 *   npm run db:generate && npx tsx scripts/generar-migraciones.ts
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "drizzle");
const salida = join(process.cwd(), "lib", "db", "migraciones.ts");

const archivos = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

const bloques = archivos.map((archivo) => {
  const sentencias = readFileSync(join(dir, archivo), "utf8")
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
  return `  {\n    nombre: ${JSON.stringify(archivo)},\n    sentencias: [\n${sentencias
    .map((s) => `      ${JSON.stringify(s)},`)
    .join("\n")}\n    ],\n  },`;
});

writeFileSync(
  salida,
  `// Generado por scripts/generar-migraciones.ts. No editar a mano.\n` +
    `// Para regenerarlo: npm run db:generate && npx tsx scripts/generar-migraciones.ts\n\n` +
    `export type Migracion = { nombre: string; sentencias: string[] };\n\n` +
    `export const migraciones: Migracion[] = [\n${bloques.join("\n")}\n];\n`,
);

console.log(`${archivos.length} migracion(es) -> lib/db/migraciones.ts`);
