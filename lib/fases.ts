/**
 * Algunas ligas traen varias tablas en la misma temporada («Apertura - Group A»,
 * «Clausura - Group B», «Tabla Anual»). Estas funciones las separan por fase.
 * Las usan la página de cada liga y la tabla de la portada, para que las dos
 * muestren por defecto la misma fase.
 */

/** «Group A» → «Grupo A». El resto queda como lo manda la API. */
export function traducirGrupo(nombre: string): string {
  return nombre.replace(/\bGroup\b/g, "Grupo");
}

export function separarFase(nombre: string): { fase: string; grupo: string } {
  const i = nombre.indexOf(" - ");
  if (i > 0) return { fase: nombre.slice(0, i).trim(), grupo: nombre.slice(i + 3).trim() };
  return { fase: nombre, grupo: "" };
}

export const esAcumulada = (fase: string) => /anual|annual|aggregate|promedio|average/i.test(fase);

/** Las fases en el orden en que aparecen. */
export function fasesDe(nombres: string[]): string[] {
  const fases: string[] = [];
  for (const n of nombres) {
    const { fase } = separarFase(n);
    if (!fases.includes(fase)) fases.push(fase);
  }
  return fases;
}

/** La última fase que no sea una tabla acumulada (el Clausura antes que el Apertura, y los dos antes que la anual). */
export function fasePorDefecto(fases: string[]): string | undefined {
  return [...fases].reverse().find((f) => !esAcumulada(f)) ?? fases[0];
}
