/** Campeones de cada competición (ver scripts/campeones.ts). */
export type Edicion = {
  /** Cómo se muestra la temporada: «2024-25», «2024», «Apertura 2009». */
  t: string;
  /** Año en que terminó, para ordenar. */
  a: number;
  /** Campeón, como figura en la fuente. */
  c: string;
  /** Id de Wikidata del campeón: así se lo vincula con el club en Golero. */
  q?: string;
  /** País del campeón (en inglés), para las selecciones. */
  p?: string;
  /** Aclaración: competición anterior, título compartido. */
  n?: string;
};
export type ListaCampeones = {
  /** Nombre, para las copas que no tienen página propia en Golero (Recopa, supercopas…). */
  nombre?: string;
  fuente: "wikidata" | "wikipedia";
  /** Dirección de la fuente, para citarla. */
  url: string;
  /** Faltan campeones en la fuente (menos del 85 % de las temporadas terminadas). */
  incompleta: boolean;
  ediciones: Edicion[];
};

