"use client";

/**
 * Ventana para registrarse que aparece al entrar a quien no tiene sesión.
 * Se puede cerrar; cerrada, no vuelve a salir hasta el día siguiente. A los
 * que ya ingresaron no les aparece nunca. Se decide en el navegador (con
 * /api/mi-estado) para no romper el cacheo de las páginas.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const CLAVE = "golero:registro-cerrado";
const SIN_AVISO = /^\/(registro|ingresar|recuperar|cuenta|privacidad|admin)/;

const hoy = () => new Date().toISOString().slice(0, 10);

export function AvisoRegistro() {
  const ruta = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (SIN_AVISO.test(ruta ?? "")) return;
    let cerradoHoy = false;
    try {
      cerradoHoy = localStorage.getItem(CLAVE) === hoy();
    } catch {
      /* sin almacenamiento: se muestra igual */
    }
    if (cerradoHoy) return;
    let cancelado = false;
    // Un momento después de cargar, para no tapar la página apenas aparece.
    const t = setTimeout(() => {
      fetch("/api/mi-estado", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: { autenticado?: boolean }) => {
          if (!cancelado && d && d.autenticado === false) setVisible(true);
        })
        .catch(() => {});
    }, 1200);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [ruta]);

  useEffect(() => {
    if (!visible) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });

  function cerrar() {
    try {
      localStorage.setItem(CLAVE, hoy());
    } catch {
      /* nada */
    }
    setVisible(false);
  }

  if (!visible) return null;
  const volverA = encodeURIComponent(ruta || "/");
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="aviso-registro-titulo" onClick={cerrar}>
      <div className="relative w-full max-w-[420px] rounded-[16px] border border-line bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={cerrar} aria-label="Cerrar" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-xl text-mut hover:text-ink">
          ×
        </button>
        <p className="font-display text-2xl font-bold">
          <span className="text-acc">GOL</span>ERO
        </p>
        <h2 id="aviso-registro-titulo" className="mt-3 font-display text-xl font-bold">
          Creá tu cuenta gratis
        </h2>
        <ul className="mt-3 flex flex-col gap-1.5 text-sm text-mut">
          <li>⚽ Jugá los minijuegos y sumá fichas</li>
          <li>🏆 Entrá en los rankings y desafiá a tus amigos</li>
          <li>⭐ Elegí tu equipo y seguí tus favoritos</li>
        </ul>
        <div className="mt-5 flex flex-col gap-2">
          <Link href={`/registro?volverA=${volverA}`} onClick={() => setVisible(false)} className="flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
            Registrarme
          </Link>
          <Link href={`/ingresar?volverA=${volverA}`} onClick={() => setVisible(false)} className="flex h-11 items-center justify-center rounded-[10px] border border-line px-4 text-sm font-medium hover:text-acc">
            Ya tengo cuenta
          </Link>
          <button type="button" onClick={cerrar} className="mt-1 text-xs text-mut hover:text-ink">
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
}
