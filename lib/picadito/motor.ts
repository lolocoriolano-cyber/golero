/**
 * Motor de «Picadito»: fútbol 2D visto desde arriba, al estilo de HaxBall.
 * Física sencilla de círculos (jugadores y pelota) con rebotes, una patada y
 * jugadores manejados por la computadora. Sin dependencias ni dibujo: lo
 * dibuja components/juegos/Picadito.tsx. Corre a paso fijo de 60 por segundo.
 */

export const ANCHO = 840;
export const ALTO = 400;
/** Margen fuera de la cancha (donde está el arco y se puede correr un poco). */
export const BORDE = 40;
export const ARCO = 130; // ancho del arco
export const FONDO_ARCO = 34;
export const R_JUGADOR = 15;
export const R_PELOTA = 10;
export const R_POSTE = 6;
export const DURACION = 180; // segundos de partido
/** Segundos máximos de gol de oro. */
export const ORO_MAX = 120;

const ACEL = 0.11;
const ACEL_PATEANDO = 0.075;
const ROCE_JUGADOR = 0.96;
const ROCE_PELOTA = 0.99;
const FUERZA_PATADA = 5.6;
const ALCANCE_PATADA = 4;
const MASA_JUGADOR = 1;
const MASA_PELOTA = 0.5;
const REBOTE_PARED = 0.5;

export type Equipo = "local" | "visita";
export type Dificultad = "facil" | "normal" | "dificil";

export type Cuerpo = { x: number; y: number; vx: number; vy: number; r: number; m: number };
export type Jugador = Cuerpo & {
  equipo: Equipo;
  /** El que maneja la persona; los demás, la computadora. */
  humano: boolean;
  pateando: boolean;
  /** Cuadros desde la última patada (para que no patee en ráfaga). */
  enfriar: number;
  rol: "ataque" | "defensa";
};
export type Entrada = { x: number; y: number; patear: boolean };

export type Estado = {
  jugadores: Jugador[];
  pelota: Cuerpo;
  goles: Record<Equipo, number>;
  /** Cuadros jugados (60 por segundo). */
  cuadros: number;
  /** Cuadros de festejo después de un gol (el juego espera). */
  festejo: number;
  ultimoGol: Equipo | null;
  /** Quién saca del medio después del gol. */
  saque: Equipo;
  /** Gol de oro: tiempo cumplido con empate. */
  oro: boolean;
  terminado: boolean;
  dificultad: Dificultad;
};

/** Los postes: cuatro círculos fijos en las esquinas de los arcos. */
export const POSTES: Array<{ x: number; y: number }> = [
  { x: 0, y: ALTO / 2 - ARCO / 2 },
  { x: 0, y: ALTO / 2 + ARCO / 2 },
  { x: ANCHO, y: ALTO / 2 - ARCO / 2 },
  { x: ANCHO, y: ALTO / 2 + ARCO / 2 },
];

/** El local ataca hacia la derecha; la visita, hacia la izquierda. */
const arcoRival = (e: Equipo) => (e === "local" ? ANCHO : 0);
const arcoPropio = (e: Equipo) => (e === "local" ? 0 : ANCHO);

function posicionesIniciales(n: number, e: Equipo, saca: boolean): Array<{ x: number; y: number; rol: "ataque" | "defensa" }> {
  const lado = e === "local" ? -1 : 1;
  const cx = ANCHO / 2;
  if (n === 1) return [{ x: cx + lado * (saca ? 40 : 130), y: ALTO / 2, rol: "ataque" }];
  return [
    { x: cx + lado * (saca ? 40 : 110), y: ALTO / 2 + (saca ? 0 : -60), rol: "ataque" },
    { x: cx + lado * 290, y: ALTO / 2 + (saca ? 50 : 60), rol: "defensa" },
  ];
}

export function nuevoPartido(porEquipo: 1 | 2, dificultad: Dificultad): Estado {
  const jugadores: Jugador[] = [];
  for (const equipo of ["local", "visita"] as Equipo[]) {
    posicionesIniciales(porEquipo, equipo, equipo === "local").forEach((p, i) => {
      jugadores.push({ ...p, vx: 0, vy: 0, r: R_JUGADOR, m: MASA_JUGADOR, equipo, humano: equipo === "local" && i === 0, pateando: false, enfriar: 0 });
    });
  }
  return {
    jugadores,
    pelota: { x: ANCHO / 2, y: ALTO / 2, vx: 0, vy: 0, r: R_PELOTA, m: MASA_PELOTA },
    goles: { local: 0, visita: 0 },
    cuadros: 0,
    festejo: 0,
    ultimoGol: null,
    saque: "local",
    oro: false,
    terminado: false,
    dificultad,
  };
}

function reubicar(s: Estado) {
  const porEquipo = s.jugadores.filter((j) => j.equipo === "local").length;
  for (const equipo of ["local", "visita"] as Equipo[]) {
    const pos = posicionesIniciales(porEquipo, equipo, s.saque === equipo);
    s.jugadores
      .filter((j) => j.equipo === equipo)
      .forEach((j, i) => {
        j.x = pos[i].x;
        j.y = pos[i].y;
        j.vx = 0;
        j.vy = 0;
      });
  }
  s.pelota = { ...s.pelota, x: ANCHO / 2, y: ALTO / 2, vx: 0, vy: 0 };
}

// ---------------------------------------------------------------------------
// Física
// ---------------------------------------------------------------------------

function choque(a: Cuerpo, b: Cuerpo, bFijo = false) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (d === 0 || d >= min) return;
  const nx = dx / d;
  const ny = dy / d;
  const solapa = min - d;
  const ia = 1 / a.m;
  const ib = bFijo ? 0 : 1 / b.m;
  const total = ia + ib;
  a.x -= nx * solapa * (ia / total);
  a.y -= ny * solapa * (ia / total);
  b.x += nx * solapa * (ib / total);
  b.y += ny * solapa * (ib / total);
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel > 0) return;
  const imp = (-(1 + 0.5) * rel) / total;
  a.vx -= imp * nx * ia;
  a.vy -= imp * ny * ia;
  b.vx += imp * nx * ib;
  b.vy += imp * ny * ib;
}

/** Paredes de la pelota: rebota en los bordes, salvo por la boca del arco. */
function paredesPelota(p: Cuerpo) {
  const enBoca = Math.abs(p.y - ALTO / 2) < ARCO / 2 - p.r / 2;
  if (p.y < p.r) {
    p.y = p.r;
    p.vy = -p.vy * REBOTE_PARED;
  } else if (p.y > ALTO - p.r) {
    p.y = ALTO - p.r;
    p.vy = -p.vy * REBOTE_PARED;
  }
  if (!enBoca) {
    if (p.x < p.r) {
      p.x = p.r;
      p.vx = -p.vx * REBOTE_PARED;
    } else if (p.x > ANCHO - p.r) {
      p.x = ANCHO - p.r;
      p.vx = -p.vx * REBOTE_PARED;
    }
  } else {
    // Dentro del arco: la red.
    const arriba = ALTO / 2 - ARCO / 2 + p.r;
    const abajo = ALTO / 2 + ARCO / 2 - p.r;
    if (p.x < 0 || p.x > ANCHO) {
      if (p.y < arriba) {
        p.y = arriba;
        p.vy = -p.vy * 0.3;
      } else if (p.y > abajo) {
        p.y = abajo;
        p.vy = -p.vy * 0.3;
      }
    }
    if (p.x < -FONDO_ARCO + p.r) {
      p.x = -FONDO_ARCO + p.r;
      p.vx = -p.vx * 0.2;
    } else if (p.x > ANCHO + FONDO_ARCO - p.r) {
      p.x = ANCHO + FONDO_ARCO - p.r;
      p.vx = -p.vx * 0.2;
    }
  }
}

function paredesJugador(j: Jugador) {
  const lim = BORDE - 6;
  j.x = Math.max(-lim + j.r, Math.min(ANCHO + lim - j.r, j.x));
  j.y = Math.max(-lim + j.r, Math.min(ALTO + lim - j.r, j.y));
}

// ---------------------------------------------------------------------------
// Computadora
// ---------------------------------------------------------------------------

const NIVEL: Record<Dificultad, { velocidad: number; puntería: number; reaccion: number; patea: number }> = {
  facil: { velocidad: 0.62, puntería: 70, reaccion: 0.12, patea: 0.35 },
  normal: { velocidad: 0.82, puntería: 38, reaccion: 0.3, patea: 0.65 },
  dificil: { velocidad: 0.97, puntería: 16, reaccion: 0.6, patea: 0.9 },
};

/** Qué hace un jugador de la computadora en este cuadro. */
export function pensar(s: Estado, j: Jugador, azar: () => number): Entrada {
  const n = NIVEL[s.dificultad];
  // Los compañeros del humano juegan como «normal».
  const nivel = j.equipo === "local" ? NIVEL.normal : n;
  const b = s.pelota;
  const gx = arcoRival(j.equipo);
  // Apunta al palo más lejano del rival que está más cerca de su arco, con
  // un error que depende del nivel (cambia cada medio segundo, no a cada cuadro).
  const rivales = s.jugadores.filter((o) => o.equipo !== j.equipo);
  const arquero = rivales.reduce((a, o) => (Math.abs(o.x - gx) < Math.abs(a.x - gx) ? o : a), rivales[0]);
  const palo = arquero && arquero.y > ALTO / 2 ? -1 : 1;
  const error = (((s.cuadros >> 5) * 7919 + j.x) % 100) / 100 - 0.5;
  const gy = ALTO / 2 + palo * (ARCO / 2 - 18) + error * nivel.puntería;
  const dirx = gx - b.x;
  const diry = gy - b.y;
  const dl = Math.hypot(dirx, diry) || 1;
  const ux = dirx / dl;
  const uy = diry / dl;

  let tx: number;
  let ty: number;
  const propio = arcoPropio(j.equipo);
  const pelotaDeMiLado = j.equipo === "local" ? b.x < ANCHO * 0.45 : b.x > ANCHO * 0.55;
  const compañeros = s.jugadores.filter((o) => o.equipo === j.equipo && o !== j);
  const masCerca = compañeros.every((o) => Math.hypot(o.x - b.x, o.y - b.y) >= Math.hypot(j.x - b.x, j.y - b.y));

  if (j.rol === "defensa" && !(pelotaDeMiLado && masCerca)) {
    // Se para entre la pelota y su arco.
    const px = propio + (j.equipo === "local" ? 1 : -1) * 110;
    tx = px + (b.x - px) * 0.3;
    ty = ALTO / 2 + (b.y - ALTO / 2) * 0.45;
  } else {
    // Va a un punto detrás de la pelota, mirando al arco rival.
    const atras = j.r + b.r + 6;
    tx = b.x - ux * atras;
    ty = b.y - uy * atras;
    // Si está del lado equivocado de la pelota, la rodea.
    const delante = (j.x - b.x) * ux + (j.y - b.y) * uy > 0;
    if (delante) ty += j.y < b.y ? -40 : 40;
    // Anticipa un poco el movimiento de la pelota.
    tx += b.vx * 8 * nivel.reaccion;
    ty += b.vy * 8 * nivel.reaccion;
  }

  const mx = tx - j.x;
  const my = ty - j.y;
  const ml = Math.hypot(mx, my);
  const mov = ml < 4 ? { x: 0, y: 0 } : { x: (mx / ml) * nivel.velocidad, y: (my / ml) * nivel.velocidad };

  // Patea si tiene la pelota adelante, mirando más o menos al arco rival.
  const dbx = b.x - j.x;
  const dby = b.y - j.y;
  const db = Math.hypot(dbx, dby);
  const alineado = (dbx * ux + dby * uy) / (db || 1) > 0.35;
  const despeje = dbx * (gx - j.x) > 0;
  // Si la pelota casi no se mueve y hay un rival encima, la saca como sea: así no se traba.
  const rivalCerca = s.jugadores.some((o) => o.equipo !== j.equipo && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r + 12);
  const trabada = Math.hypot(b.vx, b.vy) < 0.6 && rivalCerca;
  const patear = db < j.r + b.r + ALCANCE_PATADA + 2 && (alineado || despeje || trabada) && azar() < nivel.patea;
  return { x: mov.x, y: mov.y, patear };
}

// ---------------------------------------------------------------------------
// Un paso del juego
// ---------------------------------------------------------------------------

export type Evento = { tipo: "gol"; equipo: Equipo } | { tipo: "patada" } | { tipo: "fin" } | { tipo: "oro" };

/**
 * Avanza un cuadro. `humano` es lo que aprieta la persona. Devuelve lo que
 * pasó (gol, patada, fin) para los sonidos y los carteles.
 */
export function paso(s: Estado, humano: Entrada, azar: () => number = Math.random): Evento[] {
  const eventos: Evento[] = [];
  if (s.terminado) return eventos;

  if (s.festejo > 0) {
    s.festejo--;
    if (s.festejo === 0) {
      if (s.oro) {
        s.terminado = true;
        eventos.push({ tipo: "fin" });
        return eventos;
      }
      reubicar(s);
    }
    return eventos;
  }

  s.cuadros++;

  for (const j of s.jugadores) {
    const e = j.humano ? humano : pensar(s, j, azar);
    const l = Math.hypot(e.x, e.y);
    const ax = l > 1 ? e.x / l : e.x;
    const ay = l > 1 ? e.y / l : e.y;
    const acel = e.patear ? ACEL_PATEANDO : ACEL;
    j.vx = (j.vx + ax * acel) * ROCE_JUGADOR;
    j.vy = (j.vy + ay * acel) * ROCE_JUGADOR;
    j.pateando = e.patear;
    if (j.enfriar > 0) j.enfriar--;
  }

  for (const j of s.jugadores) {
    j.x += j.vx;
    j.y += j.vy;
  }
  const b = s.pelota;
  b.vx *= ROCE_PELOTA;
  b.vy *= ROCE_PELOTA;
  b.x += b.vx;
  b.y += b.vy;

  // Choques.
  for (let i = 0; i < s.jugadores.length; i++) {
    for (let k = i + 1; k < s.jugadores.length; k++) choque(s.jugadores[i], s.jugadores[k]);
    choque(s.jugadores[i], b);
  }
  for (const p of POSTES) {
    const poste = { x: p.x, y: p.y, vx: 0, vy: 0, r: R_POSTE, m: 1e9 };
    choque(b, poste, true);
    for (const j of s.jugadores) choque(j, poste, true);
  }

  // Patadas.
  for (const j of s.jugadores) {
    if (!j.pateando || j.enfriar > 0) continue;
    const dx = b.x - j.x;
    const dy = b.y - j.y;
    const d = Math.hypot(dx, dy);
    if (d <= j.r + b.r + ALCANCE_PATADA) {
      b.vx += (dx / d) * FUERZA_PATADA;
      b.vy += (dy / d) * FUERZA_PATADA;
      j.enfriar = 12;
      if (j.humano) eventos.push({ tipo: "patada" });
    }
  }

  paredesPelota(b);
  for (const j of s.jugadores) paredesJugador(j);

  // ¿Gol?
  const enArco = Math.abs(b.y - ALTO / 2) < ARCO / 2;
  let gol: Equipo | null = null;
  if (enArco && b.x < -b.r) gol = "visita";
  else if (enArco && b.x > ANCHO + b.r) gol = "local";
  if (gol) {
    s.goles[gol]++;
    s.ultimoGol = gol;
    s.saque = gol === "local" ? "visita" : "local";
    s.festejo = 120;
    eventos.push({ tipo: "gol", equipo: gol });
    return eventos;
  }

  // El gol de oro dura como mucho 2 minutos: después, empate.
  if (s.oro && s.cuadros >= (DURACION + ORO_MAX) * 60) {
    s.terminado = true;
    eventos.push({ tipo: "fin" });
    return eventos;
  }
  // Fin del tiempo: si hay empate, gol de oro.
  if (!s.oro && s.cuadros >= DURACION * 60) {
    if (s.goles.local === s.goles.visita) {
      s.oro = true;
      eventos.push({ tipo: "oro" });
    } else {
      s.terminado = true;
      eventos.push({ tipo: "fin" });
    }
  }
  return eventos;
}

/** Segundos que quedan (0 en el gol de oro). */
export const quedan = (s: Estado) => Math.max(0, DURACION - Math.floor(s.cuadros / 60));
