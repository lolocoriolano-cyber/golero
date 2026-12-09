import Link from "next/link";
import { Buscador } from "./Buscador";
import { Fichas } from "./Fichas";
import { InstalarApp } from "./InstalarApp";
import { TopNav } from "./NavLinks";

export function Header() {
  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
        <Link href="/" className="font-display text-[22px] font-bold"><span className="text-acc">GOL</span>ERO</Link>
        <Buscador />
        <div className="flex flex-wrap justify-end gap-2">
          <Link href="/favoritos" className="hidden h-11 items-center rounded-[10px] border border-line px-4 text-sm hover:text-acc md:flex">Mis favoritos</Link>
          {/* Las fichas las pide el navegador aparte. El encabezado no lee la
              cookie a propósito: si lo hiciera, todas las páginas pasarían a
              generarse en cada visita y perderíamos el cacheo de las tablas y
              los partidos. */}
          <Fichas />
          <Link href="/censo" className="flex h-11 items-center rounded-[10px] border border-line px-3 text-sm hover:text-acc sm:px-4">Censo</Link>
          <Link href="/amigos" className="flex h-11 items-center rounded-[10px] border border-line px-3 text-sm hover:text-acc sm:px-4">Amigos</Link>
          <Link href="/misiones" className="flex h-11 items-center rounded-[10px] border border-line px-3 text-sm hover:text-acc sm:px-4">Misiones</Link>
          <Link href="/cuenta" className="flex h-11 items-center rounded-[10px] border border-line px-4 text-sm hover:text-acc">Cuenta</Link>
          <InstalarApp />
        </div>
      </div>
      <TopNav />
    </header>
  );
}
