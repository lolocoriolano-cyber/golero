/**
 * Límites de los formularios de cuenta.
 *
 * Están en su propio archivo a propósito: los formularios corren en el
 * navegador y necesitan estos números, pero no deben arrastrar el código de
 * cifrado. Acá no se importa nada de Node.
 */
export const MIN_LARGO_CLAVE = 8;
export const MAX_LARGO_CLAVE = 200;
export const MAX_LARGO_CORREO = 190;
export const MAX_LARGO_NOMBRE = 40;
export const MIN_LARGO_NOMBRE = 3;
