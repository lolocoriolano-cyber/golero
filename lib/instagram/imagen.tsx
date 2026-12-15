/**
 * Imágenes para Instagram, armadas con los datos de Golero (sin fotos de
 * terceros: solo escudos, nombres y resultados). 1080 × 1350 para el feed y
 * 1080 × 1920 para las historias.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/site";

export const VERDE = "#B6F25B";
export const FONDO = "#0D1117";
export const TARJETA = "#161B22";
export const GRIS = "#9AA4AE";

export type Formato = "feed" | "historia";
export const medidas = (f: Formato) => (f === "historia" ? { width: 1080, height: 1920 } : { width: 1080, height: 1350 });

let fuentes: Promise<Array<{ name: string; data: ArrayBuffer; weight: 400 | 500 | 700; style: "normal" }>> | null = null;

/**
 * Las fuentes están en /public/fuentes: en el hosting, node_modules solo trae
 * lo que el build detecta como necesario y los .woff de @fontsource no vienen.
 * Si el archivo no está en disco, se pide por HTTP al propio sitio.
 */
async function archivo(nombre: string): Promise<ArrayBuffer> {
  try {
    const b = await readFile(join(process.cwd(), "public", "fuentes", nombre));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  } catch {
    const r = await fetch(`${SITE_URL}/fuentes/${nombre}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`No se pudo cargar la fuente ${nombre}`);
    return r.arrayBuffer();
  }
}

function cargarFuentes() {
  if (!fuentes) {
    fuentes = Promise.all([
      archivo("inter-latin-400-normal.woff").then((data) => ({ name: "Inter", data, weight: 400 as const, style: "normal" as const })),
      archivo("inter-latin-700-normal.woff").then((data) => ({ name: "Inter", data, weight: 700 as const, style: "normal" as const })),
      archivo("space-grotesk-latin-700-normal.woff").then((data) => ({ name: "Grotesk", data, weight: 700 as const, style: "normal" as const })),
    ]).catch((e) => {
      fuentes = null; // que se reintente en la próxima imagen
      throw e;
    });
  }
  return fuentes;
}

/**
 * Escudo como data URI. Solo PNG, JPEG, GIF o SVG (el generador no entiende
 * WebP); si no se puede, se devuelve null y se muestran las iniciales.
 */
export async function escudo(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const abs = url.startsWith("http") ? url : `https://golero.net${url}`;
    const r = await fetch(abs, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const tipo = (r.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!/^image\/(png|jpeg|gif|svg\+xml)$/.test(tipo)) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > 1_500_000) return null;
    return `data:${tipo};base64,${b.toString("base64")}`;
  } catch {
    return null;
  }
}

export function Escudo({ src, nombre, size }: { src: string | null; nombre: string; size: number }) {
  if (src) return <img src={src} width={size} height={size} style={{ objectFit: "contain" }} />;
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        background: TARJETA,
        border: `4px solid ${VERDE}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: VERDE,
        fontSize: size * 0.36,
        fontFamily: "Grotesk",
      }}
    >
      {iniciales}
    </div>
  );
}

export function Marca({ size = 64 }: { size?: number }) {
  return (
    <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: size, letterSpacing: -1 }}>
      <span style={{ color: VERDE }}>GOL</span>
      <span style={{ color: "#FFFFFF" }}>ERO</span>
    </div>
  );
}

/** Marco común: marca arriba, contenido al centro, dirección abajo. */
export function Marco({ formato, etiqueta, children }: { formato: Formato; etiqueta: string; children: React.ReactNode }) {
  const { width, height } = medidas(formato);
  return (
    <div
      style={{
        width,
        height,
        background: FONDO,
        display: "flex",
        flexDirection: "column",
        padding: formato === "historia" ? "140px 72px" : "72px 72px",
        fontFamily: "Inter",
        color: "#FFFFFF",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Marca />
        <div
          style={{
            display: "flex",
            background: VERDE,
            color: FONDO,
            fontWeight: 700,
            fontSize: 30,
            padding: "10px 26px",
            borderRadius: 999,
            letterSpacing: 1,
          }}
        >
          {etiqueta}
        </div>
      </div>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center" }}>{children}</div>
      <div style={{ display: "flex", justifyContent: "center", fontSize: 34, color: GRIS }}>
        Todo el fútbol en <span style={{ color: VERDE, fontWeight: 700, marginLeft: 10 }}>golero.net</span>
      </div>
    </div>
  );
}

/**
 * Instagram solo acepta fotos en JPEG, y el generador da PNG: se convierte
 * con librerías en JavaScript puro (sin dependencias nativas, que fallan en
 * este hosting).
 */
export async function responder(formato: Formato, nodo: React.ReactElement) {
  const png = Buffer.from(
    await new ImageResponse(nodo, { ...medidas(formato), fonts: await cargarFuentes() }).arrayBuffer(),
  );
  const { PNG } = await import("pngjs");
  const jpeg = (await import("jpeg-js")).default;
  const imagen = PNG.sync.read(png);
  // Fondo oscuro donde haya transparencia (JPEG no tiene canal alfa).
  const d = imagen.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a < 1) {
      d[i] = Math.round(d[i] * a + 13 * (1 - a));
      d[i + 1] = Math.round(d[i + 1] * a + 17 * (1 - a));
      d[i + 2] = Math.round(d[i + 2] * a + 23 * (1 - a));
      d[i + 3] = 255;
    }
  }
  const salida = jpeg.encode({ data: d, width: imagen.width, height: imagen.height }, 90).data;
  return new Response(new Uint8Array(salida), {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=300" },
  });
}
