/**
 * Finales interactivas de «Carrera de futbolista». Funciones puras con el azar
 * inyectado.
 *
 * Una final se juega así: el partido arranca con un resultado simulado, en
 * algún minuto aparece una jugada que depende de vos (un mano a mano si sos
 * de campo, o salvar un mano a mano del rival si sos portero) y, si termina
 * empatado, hay penales y el decisivo lo pateás (o lo atajás) vos.
 *
 * Lo que elegís se cruza con lo que hace el rival, que se sortea en el
 * servidor después de tu elección: no hay una opción que gane siempre.
 */
import type { Azar } from "./reglas";

export type Lado = "izq" | "centro" | "der";
export type Altura = "arriba" | "abajo";
/** Un penal: a qué parte del arco. */
export type Zona = `${Altura}-${Lado}`;
export const ZONAS: Zona[] = ["arriba-izq", "arriba-centro", "arriba-der", "abajo-izq", "abajo-centro", "abajo-der"];

export const OPCIONES_MANO_A_MANO = [
  { id: "picar", nombre: "Picarla" },
  { id: "fuerte", nombre: "Fuerte al medio" },
  { id: "cruzado", nombre: "Cruzado, al palo" },
  { id: "gambeta", nombre: "Amagar y gambetear al arquero" },
] as const;
export type ManoAMano = (typeof OPCIONES_MANO_A_MANO)[number]["id"];

export const OPCIONES_ATAJAR_MANO_A_MANO = [
  { id: "achicar", nombre: "Salir rápido a achicar" },
  { id: "esperar", nombre: "Quedarte parado y esperar" },
  { id: "tirarse", nombre: "Tirarte a los pies" },
] as const;
export type AtajarManoAMano = (typeof OPCIONES_ATAJAR_MANO_A_MANO)[number]["id"];

export type Paso = "ocasion" | "penal";

export type Final = {
  /** Nombre del torneo: «Copa Libertadores», «Mundial»… */
  torneo: string;
  /** Clave del trofeo que se gana. */
  clave: string;
  rival: string;
  /** Goles al momento de la jugada (sin contarla). */
  nos: number;
  ellos: number;
  minuto: number;
  portero: boolean;
  paso: Paso;
  /** Cómo va la tanda de penales antes de tu turno (nosotros, ellos). */
  tanda: [number, number] | null;
  /** Cuántos penales tuyos (o atajadas) van en esta final. */
  patadas?: number;
  /** Lo que pasó en cada jugada, para contarlo. */
  relato: string[];
  terminada: boolean;
  gano: boolean;
};

const limitar = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

function poisson(media: number, azar: Azar): number {
  const L = Math.exp(-Math.max(0, media));
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= azar();
  } while (p > L && k < 12);
  return k - 1;
}

/**
 * Arma la final hasta la jugada tuya. `ventaja` va de -1 (el rival es mucho
 * mejor) a 1 (tu equipo es mucho mejor).
 */
export function finalNueva(torneo: string, clave: string, rival: string, portero: boolean, ventaja: number, azar: Azar): Final {
  const v = limitar(ventaja, -1, 1);
  let nos = poisson(0.9 * Math.exp(0.35 * v), azar);
  let ellos = poisson(0.9 * Math.exp(-0.35 * v), azar);
  // La jugada tuya tiene que importar: si el partido ya está liquidado (dos
  // goles o más de diferencia), se acerca el resultado.
  while (Math.abs(nos - ellos) > 1) {
    if (nos > ellos) nos--;
    else ellos--;
  }
  const minuto = 70 + Math.floor(azar() * 20);
  return { torneo, clave, rival, nos, ellos, minuto, portero, paso: "ocasion", tanda: null, relato: [], terminada: false, gano: false };
}

/** Las opciones del paso actual, para validar lo que manda el jugador. */
export function opcionesDe(f: Final): string[] {
  if (f.terminada) return [];
  if (f.paso === "penal") return [...ZONAS];
  return f.portero ? OPCIONES_ATAJAR_MANO_A_MANO.map((o) => o.id) : OPCIONES_MANO_A_MANO.map((o) => o.id);
}

const NOMBRE_LADO: Record<Lado, string> = { izq: "la izquierda", centro: "el medio", der: "la derecha" };
const sortearLado = (azar: Azar): Lado => {
  const r = azar();
  return r < 0.42 ? "izq" : r < 0.84 ? "der" : "centro";
};

/** Probabilidad de gol de tu mano a mano según lo que hace el arquero. */
const GOL_MANO_A_MANO: Record<ManoAMano, Record<"achica" | "espera" | "tira", number>> = {
  picar: { achica: 0.85, espera: 0.25, tira: 0.85 },
  fuerte: { achica: 0.35, espera: 0.5, tira: 0.9 },
  cruzado: { achica: 0.6, espera: 0.7, tira: 0.45 },
  gambeta: { achica: 0.6, espera: 0.45, tira: 0.85 },
};
const QUE_HIZO_ARQUERO = { achica: "salió rápido a achicar", espera: "se quedó parado esperándote", tira: "se tiró antes de tiempo" } as const;

/** Probabilidad de atajar el mano a mano del rival según lo que hace el delantero. */
const ATAJA_MANO_A_MANO: Record<AtajarManoAMano, Record<"pica" | "fuerte" | "gambeta", number>> = {
  achicar: { pica: 0.15, fuerte: 0.7, gambeta: 0.45 },
  esperar: { pica: 0.8, fuerte: 0.35, gambeta: 0.55 },
  tirarse: { pica: 0.2, fuerte: 0.45, gambeta: 0.8 },
};
const QUE_HIZO_DELANTERO = { pica: "te la quiso picar", fuerte: "le pegó fuerte", gambeta: "te quiso gambetear" } as const;

/**
 * Resuelve el paso actual con tu elección. `nivel` (0 a 1) es tu valoración
 * relativa: suma un poco, pero la elección pesa más.
 */
export function jugar(f: Final, eleccion: string, nivel: number, azar: Azar): Final {
  if (f.terminada || !opcionesDe(f).includes(eleccion)) return f;
  const sig: Final = { ...f, relato: [...f.relato] };
  const extra = limitar(nivel, 0, 1) * 0.08;

  if (f.paso === "ocasion") {
    if (!f.portero) {
      const r = azar();
      const arquero = r < 0.34 ? "achica" : r < 0.67 ? "espera" : "tira";
      const p = limitar(GOL_MANO_A_MANO[eleccion as ManoAMano][arquero] + extra, 0.05, 0.95);
      const gol = azar() < p;
      const elegido = OPCIONES_MANO_A_MANO.find((o) => o.id === eleccion)?.nombre.toLowerCase() ?? eleccion;
      if (gol) sig.nos++;
      sig.relato.push(`${f.minuto}': Mano a mano. El arquero ${QUE_HIZO_ARQUERO[arquero]} y elegiste ${elegido}… ${gol ? "¡GOOOL!" : "¡no entró!"}`);
    } else {
      const r = azar();
      const delantero = r < 0.34 ? "pica" : r < 0.67 ? "fuerte" : "gambeta";
      const p = limitar(ATAJA_MANO_A_MANO[eleccion as AtajarManoAMano][delantero] + extra, 0.05, 0.95);
      const ataja = azar() < p;
      const elegido = OPCIONES_ATAJAR_MANO_A_MANO.find((o) => o.id === eleccion)?.nombre.toLowerCase() ?? eleccion;
      if (!ataja) sig.ellos++;
      sig.relato.push(`${f.minuto}': Mano a mano del rival. Elegiste ${elegido} y el delantero ${QUE_HIZO_DELANTERO[delantero]}… ${ataja ? "¡LA ATAJASTE!" : "gol de ellos."}`);
    }
    // Fin del partido.
    if (sig.nos !== sig.ellos) {
      sig.terminada = true;
      sig.gano = sig.nos > sig.ellos;
      sig.relato.push(`Final: ${sig.nos}-${sig.ellos}. ${sig.gano ? "¡Campeón!" : "Se escapó el título."}`);
      return sig;
    }
    // Empate: penales, y el decisivo es tuyo.
    sig.paso = "penal";
    const n = 3 + Math.floor(azar() * 2);
    sig.tanda = [n, n];
    sig.relato.push(
      f.portero
        ? `Final: ${sig.nos}-${sig.ellos}. Penales: van ${n}-${n} y patea el último del rival. Si lo atajás, sos campeón.`
        : `Final: ${sig.nos}-${sig.ellos}. Penales: van ${n}-${n} y te toca el último. Si lo metés y el rival falla, sos campeón.`,
    );
    return sig;
  }

  // Penal. Cada uno tuyo decide: si sale bien y el rival (o tu compañero)
  // falla, sos campeón; si no, sigue la muerte súbita. Hasta 3 por final.
  const [altura, lado] = eleccion.split("-") as [Altura, Lado];
  sig.patadas = (f.patadas ?? 0) + 1;
  const ultimo = sig.patadas >= 3;
  const [a, b] = f.tanda ?? [4, 4];

  if (!f.portero) {
    const arquero = sortearLado(azar);
    let gol: boolean;
    if (arquero === lado) gol = azar() > (altura === "abajo" ? 0.8 : 0.45) - extra;
    else gol = azar() > (altura === "arriba" ? 0.14 : 0.04) - extra / 2;
    const fuera = !gol && arquero !== lado;
    sig.relato.push(
      `Pateaste ${altura}, a ${NOMBRE_LADO[lado]}. El arquero ${arquero === "centro" ? "se quedó en el medio" : `se tiró a ${NOMBRE_LADO[arquero]}`}… ${gol ? "¡GOOOL!" : fuera ? "¡afuera!" : "¡lo atajó!"}`,
    );
    if (!gol) {
      sig.terminada = true;
      sig.gano = false;
      sig.relato.push("El rival no perdonó. Se perdió la final por penales.");
      return sig;
    }
    if (ultimo || azar() >= 0.72) {
      sig.terminada = true;
      sig.gano = true;
      sig.relato.push(ultimo ? "¡Campeón por penales!" : "¡El rival erró el suyo! ¡Campeón por penales!");
      return sig;
    }
    sig.tanda = [a + 1, b + 1];
    sig.relato.push(`El rival también la metió. Muerte súbita: van ${a + 1}-${b + 1} y vuelve a depender de vos.`);
    return sig;
  }

  // Sos portero: el rival patea y vos te tirás.
  const pateador = sortearLado(azar);
  const alturaRival: Altura = azar() < 0.3 ? "arriba" : "abajo";
  let ataja = false;
  let fuera = false;
  if (pateador === lado) ataja = azar() < (alturaRival === "abajo" ? 0.72 : 0.38) + extra;
  else fuera = azar() < (alturaRival === "arriba" ? 0.12 : 0.04);
  sig.relato.push(
    `Te tiraste ${altura}, a ${NOMBRE_LADO[lado]}. Pateó ${alturaRival}, a ${NOMBRE_LADO[pateador]}… ${ataja ? "¡LO ATAJASTE!" : fuera ? "¡la tiró afuera!" : "gol."}`,
  );
  if (ataja || fuera) {
    sig.terminada = true;
    sig.gano = true;
    sig.relato.push("¡Campeón por penales!");
    return sig;
  }
  if (ultimo || azar() >= 0.72) {
    sig.terminada = true;
    sig.gano = false;
    sig.relato.push("Erró el siguiente de tu equipo. Se perdió la final por penales.");
    return sig;
  }
  sig.tanda = [a + 1, b + 1];
  sig.relato.push(`Tu compañero la metió. Muerte súbita: van ${a + 1}-${b + 1} y patea otro del rival.`);
  return sig;
}
