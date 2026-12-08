/**
 * Claves de período para los rankings semanal y mensual.
 *
 * Se calculan con la hora de Argentina, no con UTC: si no, el ranking
 * semanal cambiaría a las 21 del domingo y el mensual el último día del mes
 * a esa misma hora, que es confuso para quien lo mira.
 *
 * La semana es la semana ISO: empieza el lunes y el año lo define el jueves,
 * así la última semana de diciembre no queda partida en dos.
 */
import { TZ } from "@/components/ui";

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function fechaLocal(d: Date): { anio: number; mes: number; dia: number } {
  const [anio, mes, dia] = fmt.format(d).split("-").map(Number);
  return { anio, mes, dia };
}

export function claveMes(d: Date = new Date()): string {
  const { anio, mes } = fechaLocal(d);
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

export function claveSemana(d: Date = new Date()): string {
  const { anio, mes, dia } = fechaLocal(d);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  // Lunes = 1 … domingo = 7
  const diaSemana = fecha.getUTCDay() || 7;
  // El jueves de esa semana decide a qué año ISO pertenece.
  const jueves = new Date(fecha.getTime() + (4 - diaSemana) * 86400000);
  const anioIso = jueves.getUTCFullYear();
  const primero = Date.UTC(anioIso, 0, 1);
  const numero = Math.ceil(((jueves.getTime() - primero) / 86400000 + 1) / 7);
  return `${anioIso}-S${String(numero).padStart(2, "0")}`;
}

export type Periodo = { tipo: "semana" | "mes"; clave: string };

export function periodosDe(d: Date = new Date()): Periodo[] {
  return [
    { tipo: "semana", clave: claveSemana(d) },
    { tipo: "mes", clave: claveMes(d) },
  ];
}

/** "Semana 50 de 2026" / "diciembre de 2026", para los títulos. */
export function nombrePeriodo(tipo: "semana" | "mes", clave: string): string {
  if (tipo === "semana") {
    const [anio, s] = clave.split("-S");
    return `Semana ${Number(s)} de ${anio}`;
  }
  const [anio, mes] = clave.split("-").map(Number);
  const nombre = new Intl.DateTimeFormat("es-AR", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(anio, mes - 1, 1)),
  );
  return `${nombre} de ${anio}`;
}
