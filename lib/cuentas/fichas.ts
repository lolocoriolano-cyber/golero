/**
 * Fichas para los minijuegos.
 *
 * No hay tarea programada que las recargue. Se guarda el saldo y la hora desde
 * la que se cuentan los ciclos (`fichas_at`); cuando hace falta saber el saldo,
 * se calcula cuántos ciclos de 8 horas pasaron desde entonces y se suman.
 *
 * El tope (30) solo frena la recarga automática. Las fichas que llegan de otro
 * lado (regalos, misiones) pueden dejar el saldo por encima y no se recortan:
 * la recarga se reanuda cuando el saldo baja del tope.
 *
 * Dos razones para hacerlo así: no gasta un cron, y el saldo queda correcto
 * aunque la página no reciba ninguna visita durante días.
 */

export const FICHAS_POR_CICLO = 10;
export const HORAS_CICLO = 8;
export const TOPE_FICHAS = 30;
/** Con cuántas fichas arranca una cuenta nueva. */
export const FICHAS_INICIALES = TOPE_FICHAS;

const MS_CICLO = HORAS_CICLO * 60 * 60 * 1000;

export type EstadoFichas = {
  fichas: number;
  /** Nueva marca desde la que contar los próximos ciclos. */
  fichasAt: Date;
  /** true si hay que guardar el cambio en la base. */
  cambio: boolean;
};

/**
 * Saldo al día de hoy. No toca la base: devuelve lo que habría que guardar.
 *
 * Mientras el saldo está en el tope no se acumula nada y el reloj arranca de
 * nuevo, así que después de gastar fichas la próxima recarga tarda 8 horas
 * completas. Es lo mismo que hacen los juegos con sistemas de energía.
 */
export function calcularFichas(fichas: number, fichasAt: Date, ahora: Date = new Date()): EstadoFichas {
  const saldo = Math.max(0, fichas);

  if (saldo >= TOPE_FICHAS) {
    // Ya está lleno (o de más): el reloj se reinicia y no se guarda progreso.
    return { fichas: saldo, fichasAt: ahora, cambio: saldo !== fichas || +fichasAt !== +ahora };
  }

  const transcurrido = ahora.getTime() - fichasAt.getTime();
  // Si la marca quedó en el futuro (cambio de hora del servidor), se endereza.
  if (transcurrido < 0) return { fichas: saldo, fichasAt: ahora, cambio: true };

  const ciclos = Math.floor(transcurrido / MS_CICLO);
  if (ciclos <= 0) return { fichas: saldo, fichasAt, cambio: saldo !== fichas };

  const nuevo = Math.min(TOPE_FICHAS, saldo + ciclos * FICHAS_POR_CICLO);
  // Si llegó al tope, el reloj arranca ahora. Si no, se guarda el resto del
  // ciclo en curso para no perder el tiempo ya esperado.
  const marca = nuevo >= TOPE_FICHAS ? ahora : new Date(fichasAt.getTime() + ciclos * MS_CICLO);
  return { fichas: nuevo, fichasAt: marca, cambio: true };
}

/** Cuándo cae la próxima recarga, o null si el saldo ya está en el tope. */
export function proximaRecarga(estado: EstadoFichas): Date | null {
  if (estado.fichas >= TOPE_FICHAS) return null;
  return new Date(estado.fichasAt.getTime() + MS_CICLO);
}

/** "3 h 12 min" para mostrar cuánto falta. */
export function faltaPara(cuando: Date, ahora: Date = new Date()): string {
  const ms = cuando.getTime() - ahora.getTime();
  if (ms <= 0) return "unos segundos";
  const minutos = Math.ceil(ms / 60000);
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  if (resto === 0) return `${horas} h`;
  return `${horas} h ${resto} min`;
}
