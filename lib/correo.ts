/**
 * Envío de correos por SMTP (el correo de Hostinger u otro).
 *
 * Variables de entorno:
 *   SMTP_USER   la casilla que envía, por ejemplo no-responder@golero.net
 *   SMTP_PASS   su contraseña
 *   SMTP_HOST   opcional, por defecto smtp.hostinger.com
 *   SMTP_PORT   opcional, por defecto 465 (SSL)
 *   MAIL_FROM   opcional, por defecto "Golero <SMTP_USER>"
 *
 * Sin SMTP_USER o SMTP_PASS no se manda nada y `correoConfigurado()` da
 * false: las pantallas que dependen del correo lo avisan en lugar de fallar.
 */
import nodemailer, { type Transporter } from "nodemailer";

export function correoConfigurado(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

let transporte: Transporter | null = null;

function obtenerTransporte(): Transporter {
  if (transporte) return transporte;
  const puerto = Number(process.env.SMTP_PORT || 465);
  transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.hostinger.com",
    port: puerto,
    secure: puerto === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
  return transporte;
}

export async function enviarCorreo(m: { para: string; asunto: string; texto: string; html: string }): Promise<void> {
  if (!correoConfigurado()) throw new Error("El correo no está configurado (faltan SMTP_USER y SMTP_PASS).");
  await obtenerTransporte().sendMail({
    from: process.env.MAIL_FROM || `Golero <${process.env.SMTP_USER}>`,
    to: m.para,
    subject: m.asunto,
    text: m.texto,
    html: m.html,
  });
}
