/**
 * Revisa el archivo de partidos históricos antes de cargarlo.
 * Busca líneas mal escritas, duplicados y valores imposibles.
 *
 *   npx tsx scripts/revisar-historicos.ts
 */
import { claveDe, partidosHistoricos } from "../lib/juegos/partidos-historicos";

const problemas: string[] = [];
const vistas = new Map<string, number>();
const porCompeticion = new Map<string, number>();
const porDificultad = new Map<number, number>();
const equipos = new Map<string, number>();

for (const p of partidosHistoricos) {
  const donde = `${p.competicion} ${p.anio} ${p.equipoA}-${p.equipoB}`;

  if (!Number.isInteger(p.anio) || p.anio < 1870 || p.anio > new Date().getFullYear()) {
    problemas.push(`${donde}: año fuera de rango (${p.anio})`);
  }
  for (const [lado, g] of [["A", p.golesA], ["B", p.golesB]] as const) {
    if (!Number.isInteger(g) || g < 0 || g > 20) problemas.push(`${donde}: goles ${lado} raros (${g})`);
  }
  if (![1, 2, 3].includes(p.dificultad)) problemas.push(`${donde}: dificultad inválida (${p.dificultad})`);
  if (!p.equipoA || !p.equipoB) problemas.push(`${donde}: falta un equipo`);
  if (p.equipoA === p.equipoB) problemas.push(`${donde}: el mismo equipo de los dos lados`);
  if (p.fecha && !/^\d{4}-\d{2}-\d{2}$/.test(p.fecha)) problemas.push(`${donde}: fecha mal escrita (${p.fecha})`);
  if (p.fecha && !p.fecha.startsWith(String(p.anio))) problemas.push(`${donde}: la fecha no coincide con el año`);

  const clave = claveDe(p);
  vistas.set(clave, (vistas.get(clave) ?? 0) + 1);
  porCompeticion.set(p.competicion, (porCompeticion.get(p.competicion) ?? 0) + 1);
  porDificultad.set(p.dificultad, (porDificultad.get(p.dificultad) ?? 0) + 1);
  equipos.set(p.equipoA, (equipos.get(p.equipoA) ?? 0) + 1);
  equipos.set(p.equipoB, (equipos.get(p.equipoB) ?? 0) + 1);
}

for (const [clave, n] of vistas) if (n > 1) problemas.push(`repetido ${n} veces: ${clave}`);

console.log(`Partidos cargados: ${partidosHistoricos.length}`);
console.log("\nPor competencia:");
for (const [c, n] of [...porCompeticion].sort((a, b) => b[1] - a[1])) console.log(`  ${n.toString().padStart(3)}  ${c}`);
console.log("\nPor dificultad:");
for (const d of [1, 2, 3]) console.log(`  ${(porDificultad.get(d) ?? 0).toString().padStart(3)}  ${["", "fácil", "media", "difícil"][d]}`);

const conVarios = [...equipos].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]);
console.log(`\nEquipos distintos: ${equipos.size}. Con 3 partidos o más: ${conVarios.length}`);
console.log("  " + conVarios.slice(0, 18).map(([e, n]) => `${e} (${n})`).join(", "));

const marcadores = new Map<string, number>();
for (const p of partidosHistoricos) {
  const m = `${p.golesA}-${p.golesB}`;
  marcadores.set(m, (marcadores.get(m) ?? 0) + 1);
}
const top = [...marcadores].sort((a, b) => b[1] - a[1]).slice(0, 6);
console.log(`\nMarcadores más frecuentes: ${top.map(([m, n]) => `${m} (${n})`).join(", ")}`);
console.log(`Si alguien contesta siempre "${top[0][0]}" acierta el ${Math.round((top[0][1] / partidosHistoricos.length) * 100)}% de las veces.`);

if (problemas.length) {
  console.log(`\n${problemas.length} PROBLEMA(S):`);
  for (const p of problemas) console.log(`  - ${p}`);
  process.exit(1);
}
console.log("\nSin problemas.");
