/**
 * Reglas y tipos de los minijuegos de opciones, sin nada de base de datos.
 *
 * Igual que lib/juegos/reglas.ts: los componentes del navegador necesitan
 * estos datos, pero no pueden arrastrar el código que habla con MySQL.
 *
 * Cómo se eligieron premios y castigos: contestar al azar tiene que dar ELO
 * negativo, y también la «estrategia tonta» más tentadora de cada juego.
 *
 * - «¿Quién ganó?»: tres opciones. Los equipos se muestran en orden al azar
 *   (en los partidos históricos el ganador suele estar cargado primero, y eso
 *   regalaría la respuesta). Así, elegir siempre al de la izquierda acierta
 *   alrededor del 40% de las veces: 0,40 × 12 − 0,60 × 10 = −1,2. Al azar,
 *   un tercio: 4 − 6,7 = −2,7.
 * - «¿Quién tiene más puntos?»: dos opciones, nunca empatados en puntos.
 *   Al azar: 0,5 × 10 − 0,5 × 12 = −1.
 * - «¿De quién es esta campaña?»: cuatro opciones. Al azar:
 *   0,25 × 30 − 0,75 × 12 = −1,5.
 *
 * Son un primer cálculo, como los del otro juego: con jugadas reales conviene
 * revisarlos.
 */

export type JuegoOpciones = {
  id: "ganador" | "tabla" | "campana";
  nombre: string;
  resumen: string;
  segundos: number;
  premio: number;
  castigo: number;
  reglas: string[];
};

export const JUEGOS_OPCIONES: JuegoOpciones[] = [
  {
    id: "ganador",
    nombre: "¿Quién ganó?",
    resumen:
      "Un partido de verdad y tres botones: ganó uno, ganó el otro o empataron. Rápido, para jugar varias seguidas.",
    segundos: 10,
    premio: 12,
    castigo: 10,
    reglas: [
      "Cuenta el resultado del partido, con alargue si lo hubo.",
      "Si se definió por penales, la respuesta correcta es «Empate».",
      "Los equipos aparecen en orden al azar: el primero no es siempre el local ni el ganador.",
      "No te repetimos un partido hasta que los hayas jugado todos.",
    ],
  },
  {
    id: "tabla",
    nombre: "¿Quién tiene más puntos?",
    resumen:
      "Dos equipos de la misma tabla de posiciones, de las ligas que seguimos. Elegí el que tiene más puntos.",
    segundos: 10,
    premio: 10,
    castigo: 12,
    reglas: [
      "Las tablas son las que trae la API, con la fecha en que se actualizaron.",
      "Nunca te mostramos dos equipos empatados en puntos.",
      "Como las tablas cambian cada fecha, la misma pareja puede volver más adelante con otra respuesta.",
    ],
  },
  {
    id: "campana",
    nombre: "¿De quién es esta campaña?",
    resumen:
      "Te mostramos partidos jugados, ganados, empatados, perdidos, goles y puntos de un equipo. Adiviná cuál es entre cuatro.",
    segundos: 20,
    premio: 30,
    castigo: 12,
    reglas: [
      "Los cuatro equipos son de la misma tabla.",
      "La posición no se muestra hasta que contestás: es la gracia.",
      "Solo entran equipos con al menos 3 partidos jugados.",
    ],
  },
];

export const juegoOpciones = (id: string): JuegoOpciones | undefined => JUEGOS_OPCIONES.find((j) => j.id === id);

export type Opcion = { id: string; texto: string; escudo?: string | null };

/** Lo que ve el navegador antes de contestar. No incluye la respuesta. */
export type PreguntaOpciones = {
  rondaId: number;
  juego: string;
  /** Líneas chicas de arriba: competencia, instancia, año. */
  contexto: string[];
  enunciado: string;
  /** Datos para mostrar en grilla, como la línea de la tabla en «campaña». */
  datos?: Array<{ etiqueta: string; valor: string }>;
  opciones: Opcion[];
  /** Milisegundos que quedan según el reloj del servidor. */
  restaMs: number;
};

/** Lo que se muestra después de contestar. */
export type Revelado = { titulo: string; lineas: string[]; fuente?: string };

export type ResolucionOpciones = {
  acerto: boolean;
  porTiempo: boolean;
  respuesta: string | null;
  correcta: string;
  opciones: Opcion[];
  contexto: string[];
  enunciado: string;
  revelado: Revelado;
  eloDelta: number;
  eloNuevo: number;
};
