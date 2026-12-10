/**
 * Motor de «Picadito»: fútbol 2D visto desde arriba. Física sencilla de
 * círculos (jugadores y pelota) con rebotes, más lo propio de Golero:
 * patada cargada, turbo con energía y poderes que aparecen en la cancha.
 * Sin dependencias ni dibujo: lo dibuja components/juegos/Picadito.tsx.
 * Corre a paso fijo de 60 por segundo.
 */

/** Medidas de la cancha. */
export type Campo = { ancho: number; alto: number; arco: number };
export type Tamano = "chica" | "mediana" | "grande";
export const TAMANOS: Record<Tamano, Campo> = {
  chica: { ancho: 600, alto: 300, arco: 104 },
  mediana: { ancho: 720, alto: 350, arco: 118 },
  grande: { ancho: 840, alto: 400, arco: 130 },
};
/** Tamaño por defecto: chica en 1 contra 1, grande en 2 contra 2. */
export const tamanoPorDefecto = (porEquipo: 1 | 2): Tamano => (porEquipo === 1 ? "chica" : "grande");
export const CAMPOS: Record<1 | 2, Campo> = { 1: TAMANOS.chica, 2: TAMANOS.grande };

export type Opciones = {
  tamano: Tamano;
  poderes: boolean;
  /** Eliminación directa: el gol de oro no tiene límite (no hay empate). */
  eliminacion?: boolean;
};
export const opcionesValidas = (o: Partial<Opciones> | null | undefined, porEquipo: 1 | 2): Opciones => ({
  tamano: o?.tamano && o.tamano in TAMANOS ? o.tamano : tamanoPorDefecto(porEquipo),
  poderes: o?.poderes !== false,
  eliminacion: o?.eliminacion === true,
});
/** Margen fuera de la cancha (donde está el arco y se puede correr un poco). */
export const BORDE = 36;
export const FONDO_ARCO = 30;
export const R_JUGADOR = 15;
export const R_PELOTA = 7;
export const R_POSTE = 5;
export const DURACION = 180; // segundos de partido
/** Segundos máximos de gol de oro. */
export const ORO_MAX = 120;
/** El primero que llega a esta cantidad de goles gana. */
export const GOLES_MAX = 5;
/** Cuadros que se puede cargar la patada (a fondo, casi el doble de fuerte). */
export const CARGA_MAX = 40;
export const ENERGIA_MAX = 100;

const ACEL = 0.11;
const ACEL_PATEANDO = 0.07;
const TURBO = 1.5;
const ROCE_JUGADOR = 0.96;
const ROCE_PELOTA = 0.988;
const FUERZA_PATADA = 5.2;
const ALCANCE_PATADA = 5;
const MASA_JUGADOR = 1;
const MASA_PELOTA = 0.45;
const REBOTE_PARED = 0.55;

export type Equipo = "local" | "visita";
export type Dificultad = "facil" | "normal" | "dificil";

export type PoderTipo = "rayo" | "canon" | "hielo" | "muralla";
export const PODERES: Record<PoderTipo, { icono: string; nombre: string; segundos: number }> = {
  rayo: { icono: "⚡", nombre: "Velocidad", segundos: 6 },
  canon: { icono: "💥", nombre: "Cañonazo", segundos: 10 },
  hielo: { icono: "🧊", nombre: "Rival congelado", segundos: 3 },
  muralla: { icono: "🧱", nombre: "Muralla", segundos: 7 },
};

export type Cuerpo = { x: number; y: number; vx: number; vy: number; r: number; m: number };
export type Jugador = Cuerpo & {
  equipo: Equipo;
  /** El que maneja la persona; los demás, la computadora. */
  humano: boolean;
  /** En el modo online: el que maneja otra persona (llega por la red). */
  remoto?: boolean;
  /** Lugar en la sala online (0 a 3): pares local, impares visita. */
  lugar?: number;
  pateando: boolean;
  /** Cuadros que lleva cargando la patada (solo la persona). */
  carga: number;
  /** Cuadros desde la última patada (para que no patee en ráfaga). */
  enfriar: number;
  energia: number;
  turbo: boolean;
  rol: "ataque" | "defensa";
  /** Poder activo y hasta qué cuadro dura. */
  poder: { tipo: PoderTipo; hasta: number } | null;
  /** Congelado hasta este cuadro (por el poder del rival). */
  congelado: number;
};
export type Entrada = { x: number; y: number; patear: boolean; turbo?: boolean };

export type Estado = {
  campo: Campo;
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
  /** Alguien llegó a 5: termina cuando acaba el festejo. */
  cierre: boolean;
  terminado: boolean;
  dificultad: Dificultad;
  /** Poder tirado en la cancha, esperando que alguien lo agarre. */
  poder: { x: number; y: number; tipo: PoderTipo } | null;
  /** Cuadro en que aparece el próximo poder. */
  proximoPoder: number;
  opciones: Opciones;
};

export function postes(c: Campo): Array<{ x: number; y: number }> {
  return [
    { x: 0, y: c.alto / 2 - c.arco / 2 },
    { x: 0, y: c.alto / 2 + c.arco / 2 },
    { x: c.ancho, y: c.alto / 2 - c.arco / 2 },
    { x: c.ancho, y: c.alto / 2 + c.arco / 2 },
  ];
}

/** El local ataca hacia la derecha; la visita, hacia la izquierda. */
const arcoRival = (s: Estado, e: Equipo) => (e === "local" ? s.campo.ancho : 0);
const arcoPropio = (s: Estado, e: Equipo) => (e === "local" ? 0 : s.campo.ancho);

function posicionesIniciales(c: Campo, n: number, e: Equipo, saca: boolean): Array<{ x: number; y: number; rol: "ataque" | "defensa" }> {
  const lado = e === "local" ? -1 : 1;
  const cx = c.ancho / 2;
  const cy = c.alto / 2;
  if (n === 1) return [{ x: cx + lado * (saca ? 32 : c.ancho * 0.17), y: cy, rol: "ataque" }];
  return [
    { x: cx + lado * (saca ? 32 : c.ancho * 0.13), y: cy + (saca ? 0 : -c.alto * 0.15), rol: "ataque" },
    { x: cx + lado * c.ancho * 0.345, y: cy + c.alto * 0.14, rol: "defensa" },
  ];
}

/** El lugar de la sala online de cada jugador: local 0 y 2, visita 1 y 3. */
export const lugarDe = (equipo: Equipo, i: number) => i * 2 + (equipo === "local" ? 0 : 1);

/**
 * `online`: los lugares de `personas` (además del 0, que es quien simula) los
 * manejan otras personas; los demás, la computadora. Sin `personas`, en el
 * online la otra persona es el lugar 1.
 */
export function nuevoPartido(porEquipo: 1 | 2, dificultad: Dificultad, online = false, opciones?: Partial<Opciones>, personas: number[] = [0, 1]): Estado {
  const op = opcionesValidas(opciones, porEquipo);
  const campo = TAMANOS[op.tamano];
  const jugadores: Jugador[] = [];
  for (const equipo of ["local", "visita"] as Equipo[]) {
    posicionesIniciales(campo, porEquipo, equipo, equipo === "local").forEach((p, i) => {
      jugadores.push({
        ...p,
        vx: 0,
        vy: 0,
        r: R_JUGADOR,
        m: MASA_JUGADOR,
        equipo,
        humano: equipo === "local" && i === 0,
        remoto: online && lugarDe(equipo, i) !== 0 && personas.includes(lugarDe(equipo, i)),
        lugar: lugarDe(equipo, i),
        pateando: false,
        carga: 0,
        enfriar: 0,
        energia: ENERGIA_MAX,
        turbo: false,
        poder: null,
        congelado: 0,
      });
    });
  }
  return {
    campo,
    jugadores,
    pelota: { x: campo.ancho / 2, y: campo.alto / 2, vx: 0, vy: 0, r: R_PELOTA, m: MASA_PELOTA },
    goles: { local: 0, visita: 0 },
    cuadros: 0,
    festejo: 0,
    ultimoGol: null,
    saque: "local",
    oro: false,
    cierre: false,
    terminado: false,
    dificultad,
    poder: null,
    proximoPoder: op.poderes ? 60 * 12 : Infinity,
    opciones: op,
  };
}

function reubicar(s: Estado) {
  const porEquipo = s.jugadores.filter((j) => j.equipo === "local").length;
  for (const equipo of ["local", "visita"] as Equipo[]) {
    const pos = posicionesIniciales(s.campo, porEquipo, equipo, s.saque === equipo);
    s.jugadores
      .filter((j) => j.equipo === equipo)
      .forEach((j, i) => {
        j.x = pos[i].x;
        j.y = pos[i].y;
        j.vx = 0;
        j.vy = 0;
        j.carga = 0;
      });
  }
  s.pelota = { ...s.pelota, x: s.campo.ancho / 2, y: s.campo.alto / 2, vx: 0, vy: 0 };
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
function paredesPelota(c: Campo, p: Cuerpo) {
  const enBoca = Math.abs(p.y - c.alto / 2) < c.arco / 2 - p.r / 2;
  if (p.y < p.r) {
    p.y = p.r;
    p.vy = -p.vy * REBOTE_PARED;
  } else if (p.y > c.alto - p.r) {
    p.y = c.alto - p.r;
    p.vy = -p.vy * REBOTE_PARED;
  }
  if (!enBoca) {
    if (p.x < p.r) {
      p.x = p.r;
      p.vx = -p.vx * REBOTE_PARED;
    } else if (p.x > c.ancho - p.r) {
      p.x = c.ancho - p.r;
      p.vx = -p.vx * REBOTE_PARED;
    }
  } else {
    // Dentro del arco: la red.
    const arriba = c.alto / 2 - c.arco / 2 + p.r;
    const abajo = c.alto / 2 + c.arco / 2 - p.r;
    if (p.x < 0 || p.x > c.ancho) {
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
    } else if (p.x > c.ancho + FONDO_ARCO - p.r) {
      p.x = c.ancho + FONDO_ARCO - p.r;
      p.vx = -p.vx * 0.2;
    }
  }
}

function paredesJugador(c: Campo, j: Jugador) {
  const lim = BORDE - 6;
  j.x = Math.max(-lim + j.r, Math.min(c.ancho + lim - j.r, j.x));
  j.y = Math.max(-lim + j.r, Math.min(c.alto + lim - j.r, j.y));
}

// ---------------------------------------------------------------------------
// Computadora
// ---------------------------------------------------------------------------

const NIVEL: Record<Dificultad, { velocidad: number; puntería: number; reaccion: number; patea: number; poderes: number }> = {
  facil: { velocidad: 0.62, puntería: 60, reaccion: 0.12, patea: 0.35, poderes: 0.2 },
  normal: { velocidad: 0.82, puntería: 32, reaccion: 0.3, patea: 0.65, poderes: 0.5 },
  dificil: { velocidad: 0.97, puntería: 14, reaccion: 0.6, patea: 0.9, poderes: 0.9 },
};

/** Qué hace un jugador de la computadora en este cuadro. */
export function pensar(s: Estado, j: Jugador, azar: () => number): Entrada {
  const c = s.campo;
  // Los compañeros del humano juegan como «normal».
  const nivel = j.equipo === "local" ? NIVEL.normal : NIVEL[s.dificultad];
  const b = s.pelota;
  const gx = arcoRival(s, j.equipo);
  // Apunta al palo más lejano del rival que está más cerca de su arco, con
  // un error que depende del nivel (cambia cada medio segundo).
  const rivales = s.jugadores.filter((o) => o.equipo !== j.equipo);
  const arquero = rivales.reduce((a, o) => (Math.abs(o.x - gx) < Math.abs(a.x - gx) ? o : a), rivales[0]);
  const palo = arquero && arquero.y > c.alto / 2 ? -1 : 1;
  const error = (((s.cuadros >> 5) * 7919 + Math.round(j.x)) % 100) / 100 - 0.5;
  const gy = c.alto / 2 + palo * (c.arco / 2 - 14) + error * nivel.puntería;
  const dirx = gx - b.x;
  const diry = gy - b.y;
  const dl = Math.hypot(dirx, diry) || 1;
  const ux = dirx / dl;
  const uy = diry / dl;

  let tx: number;
  let ty: number;
  const propio = arcoPropio(s, j.equipo);
  const pelotaDeMiLado = j.equipo === "local" ? b.x < c.ancho * 0.45 : b.x > c.ancho * 0.55;
  const compañeros = s.jugadores.filter((o) => o.equipo === j.equipo && o !== j);
  const dPelota = Math.hypot(j.x - b.x, j.y - b.y);
  const masCerca = compañeros.every((o) => Math.hypot(o.x - b.x, o.y - b.y) >= dPelota);

  const poder = s.poder;
  const vaPorPoder = !!poder && Math.hypot(j.x - poder.x, j.y - poder.y) < dPelota * 0.6 && ((s.cuadros >> 6) % 10) / 10 < nivel.poderes;

  if (vaPorPoder && poder) {
    tx = poder.x;
    ty = poder.y;
  } else if (j.rol === "defensa" && !(pelotaDeMiLado && masCerca)) {
    // Se para entre la pelota y su arco.
    const px = propio + (j.equipo === "local" ? 1 : -1) * c.ancho * 0.13;
    tx = px + (b.x - px) * 0.3;
    ty = c.alto / 2 + (b.y - c.alto / 2) * 0.45;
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
  const rivalCerca = rivales.some((o) => Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r + 12);
  const trabada = Math.hypot(b.vx, b.vy) < 0.6 && rivalCerca;
  const patea = db < j.r + b.r + ALCANCE_PATADA + 2 && (alineado || despeje || trabada) && azar() < nivel.patea;
  // En difícil usa el turbo para llegar primero a la pelota.
  const turbo = s.dificultad === "dificil" && j.equipo === "visita" && db > 130 && j.energia > 65;
  return { x: mov.x, y: mov.y, patear: patea, turbo };
}

// ---------------------------------------------------------------------------
// Un paso del juego
// ---------------------------------------------------------------------------

export type Evento =
  | { tipo: "gol"; equipo: Equipo }
  | { tipo: "patada"; fuerza: number }
  | { tipo: "poder"; equipo: Equipo; poder: PoderTipo; humano: boolean; lugar?: number }
  | { tipo: "fin" }
  | { tipo: "oro" };

function patear(s: Estado, j: Jugador, multiplicador: number): boolean {
  const b = s.pelota;
  const dx = b.x - j.x;
  const dy = b.y - j.y;
  const d = Math.hypot(dx, dy);
  if (d > j.r + b.r + ALCANCE_PATADA || d === 0) return false;
  let fuerza = FUERZA_PATADA * multiplicador;
  if (j.poder?.tipo === "canon") {
    fuerza *= 1.8;
    j.poder = null;
  }
  b.vx += (dx / d) * fuerza;
  b.vy += (dy / d) * fuerza;
  j.enfriar = 12;
  return true;
}

/**
 * Avanza un cuadro. `humano` es lo que aprieta la persona. Devuelve lo que
 * pasó (gol, patada, poder, fin) para los carteles y los efectos.
 */
export function paso(s: Estado, humano: Entrada, azar: () => number = Math.random, remotas: Record<number, Entrada> | null = null): Evento[] {
  const eventos: Evento[] = [];
  if (s.terminado) return eventos;
  const c = s.campo;

  if (s.festejo > 0) {
    s.festejo--;
    if (s.festejo === 0) {
      if (s.oro || s.cierre) {
        s.terminado = true;
        eventos.push({ tipo: "fin" });
        return eventos;
      }
      reubicar(s);
    }
    return eventos;
  }

  s.cuadros++;

  // Poderes: aparecen cada tanto en la zona del medio.
  if (s.opciones.poderes && !s.poder && s.cuadros >= s.proximoPoder) {
    const tipos = Object.keys(PODERES) as PoderTipo[];
    s.poder = {
      tipo: tipos[Math.floor(azar() * tipos.length)],
      x: c.ancho * (0.3 + azar() * 0.4),
      y: c.alto * (0.15 + azar() * 0.7),
    };
  }

  for (const j of s.jugadores) {
    const e = j.humano ? humano : j.remoto ? (remotas?.[j.lugar ?? -1] ?? { x: 0, y: 0, patear: false }) : pensar(s, j, azar);
    const l = Math.hypot(e.x, e.y);
    const ax = l > 1 ? e.x / l : e.x;
    const ay = l > 1 ? e.y / l : e.y;

    // Turbo: gasta energía; sin turbo, se recupera.
    j.turbo = !!e.turbo && j.energia > 2 && l > 0.1;
    if (j.turbo) j.energia = Math.max(0, j.energia - 1.1);
    else j.energia = Math.min(ENERGIA_MAX, j.energia + 0.35);

    let acel = e.patear ? ACEL_PATEANDO : ACEL;
    if (j.turbo) acel *= TURBO;
    if (j.poder?.tipo === "rayo") acel *= 1.35;
    if (j.congelado > s.cuadros) acel *= 0.35;
    j.vx = (j.vx + ax * acel) * ROCE_JUGADOR;
    j.vy = (j.vy + ay * acel) * ROCE_JUGADOR;
    if (j.enfriar > 0) j.enfriar--;
    if (j.poder && j.poder.hasta <= s.cuadros) j.poder = null;
    j.r = j.poder?.tipo === "muralla" ? R_JUGADOR * 1.6 : R_JUGADOR;
    j.m = j.poder?.tipo === "muralla" ? MASA_JUGADOR * 3 : MASA_JUGADOR;

    // Patea al apretar, si tiene la pelota cerca (como en HaxBall: sin carga).
    j.pateando = e.patear;
    j.carga = 0;
    if (e.patear && j.enfriar === 0 && patear(s, j, 1) && j.humano) eventos.push({ tipo: "patada", fuerza: j.poder ? 1 : 0 });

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
  for (const p of postes(c)) {
    const poste = { x: p.x, y: p.y, vx: 0, vy: 0, r: R_POSTE, m: 1e9 };
    choque(b, poste, true);
    for (const j of s.jugadores) choque(j, poste, true);
  }

  // ¿Alguien agarró el poder?
  if (s.poder) {
    const p = s.poder;
    const quien = s.jugadores.find((j) => Math.hypot(j.x - p.x, j.y - p.y) < j.r + 12);
    if (quien) {
      const dur = PODERES[p.tipo].segundos * 60;
      if (p.tipo === "hielo") {
        for (const o of s.jugadores) if (o.equipo !== quien.equipo) o.congelado = s.cuadros + dur;
      } else quien.poder = { tipo: p.tipo, hasta: s.cuadros + dur };
      eventos.push({ tipo: "poder", equipo: quien.equipo, poder: p.tipo, humano: quien.humano, lugar: quien.lugar });
      s.poder = null;
      s.proximoPoder = s.cuadros + 60 * (14 + Math.floor(azar() * 8));
    }
  }

  paredesPelota(c, b);
  for (const j of s.jugadores) paredesJugador(c, j);

  // ¿Gol?
  const enArco = Math.abs(b.y - c.alto / 2) < c.arco / 2;
  let gol: Equipo | null = null;
  if (enArco && b.x < -b.r) gol = "visita";
  else if (enArco && b.x > c.ancho + b.r) gol = "local";
  if (gol) {
    s.goles[gol]++;
    s.ultimoGol = gol;
    s.saque = gol === "local" ? "visita" : "local";
    s.festejo = 120;
    s.poder = null;
    eventos.push({ tipo: "gol", equipo: gol });
    // Llegó a 5: termina después del festejo (igual que el gol de oro).
    if (s.goles[gol] >= GOLES_MAX) s.cierre = true;
    return eventos;
  }

  // El gol de oro dura como mucho 2 minutos: después, empate (salvo en eliminación directa).
  if (s.oro && !s.opciones.eliminacion && s.cuadros >= (DURACION + ORO_MAX) * 60) {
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
