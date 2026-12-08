"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Item = { tipo: string; titulo: string; detalle: string; href: string; logo: string | null };

/**
 * Buscador del encabezado con sugerencias. Sin JavaScript sigue funcionando
 * como un formulario común que lleva a /buscar. Flechas para recorrer,
 * Enter para ir, Escape para cerrar.
 */
export function Buscador() {
  const router = useRouter();
  const lista = useId();
  const caja = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);

  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) {
      setItems([]);
      return;
    }
    const control = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/sugerencias?q=${encodeURIComponent(q)}`, { signal: control.signal });
        if (!r.ok) return;
        const j = (await r.json()) as { items: Item[] };
        setItems(j.items);
        setActivo(-1);
        setAbierto(true);
      } catch {
        /* cancelada o sin red: no pasa nada */
      }
    }, 200);
    return () => {
      clearTimeout(t);
      control.abort();
    };
  }, [texto]);

  useEffect(() => {
    const afuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", afuera);
    return () => document.removeEventListener("mousedown", afuera);
  }, []);

  function ir(href: string) {
    setAbierto(false);
    router.push(href);
  }

  function alTeclear(e: React.KeyboardEvent) {
    if (e.key === "Escape") setAbierto(false);
    else if (e.key === "ArrowDown" && items.length) {
      e.preventDefault();
      setAbierto(true);
      setActivo((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp" && items.length) {
      e.preventDefault();
      setActivo((a) => (a <= 0 ? items.length - 1 : a - 1));
    }
  }

  function alEnviar(e: React.FormEvent) {
    if (abierto && activo >= 0 && items[activo]) {
      e.preventDefault();
      ir(items[activo].href);
    } else setAbierto(false);
  }

  return (
    <div ref={caja} className="relative order-last w-full md:order-none md:w-auto md:max-w-[480px] md:flex-1">
      <form action="/buscar" role="search" onSubmit={alEnviar}>
        <input
          name="q"
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={() => items.length && setAbierto(true)}
          onKeyDown={alTeclear}
          autoComplete="off"
          role="combobox"
          aria-expanded={abierto && items.length > 0}
          aria-controls={lista}
          aria-activedescendant={activo >= 0 ? `${lista}-${activo}` : undefined}
          aria-label="Buscar"
          placeholder="Buscar jugadores, clubes, ligas o países"
          className="h-11 w-full rounded-[10px] border border-line bg-bg px-4 text-base md:text-sm"
        />
      </form>
      {abierto && items.length > 0 && (
        <ul id={lista} role="listbox" className="absolute left-0 right-0 top-12 z-30 max-h-[70vh] overflow-auto rounded-[10px] border border-line bg-card py-1 shadow-lg">
          {items.map((it, i) => (
            <li key={`${it.tipo}-${it.href}-${it.titulo}`} id={`${lista}-${i}`} role="option" aria-selected={i === activo}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => ir(it.href)}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${i === activo ? "bg-bg text-acc" : "hover:bg-bg"}`}
              >
                {it.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.logo} alt="" width={22} height={22} className="h-[22px] w-[22px] shrink-0 rounded-full object-contain" />
                ) : (
                  <span aria-hidden="true" className="inline-block h-[22px] w-[22px] shrink-0 rounded-full border border-dashed border-mut" />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {it.titulo}
                  {it.detalle && <span className="text-mut"> · {it.detalle}</span>}
                </span>
                <span className="shrink-0 text-xs text-mut">{it.tipo}</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => ir(`/buscar?q=${encodeURIComponent(texto.trim())}`)}
              className="w-full px-3 py-2 text-left text-sm text-acc hover:bg-bg"
            >
              Ver todos los resultados de «{texto.trim()}»
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
