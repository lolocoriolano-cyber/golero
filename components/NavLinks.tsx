"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sections } from "@/lib/site";

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function TopNav() {
  const path = usePathname();
  return (
    <nav aria-label="Principal" className="mx-auto hidden max-w-[1200px] flex-wrap gap-x-6 px-6 text-sm font-medium md:flex">
      {sections.map((s) => (
        <Link key={s.href} href={s.href} aria-current={isActive(path, s.href) ? "page" : undefined}
          className={`border-b-2 py-3 hover:text-acc ${isActive(path, s.href) ? "border-acc text-ink" : "border-transparent text-mut"}`}>
          {s.label}
        </Link>
      ))}
    </nav>
  );
}

const mobile = [
  { href: "/", label: "Inicio" },
  { href: "/en-vivo", label: "En vivo" },
  { href: "/ligas", label: "Ligas" },
  { href: "/minijuegos", label: "Minijuegos" },
  { href: "/mas", label: "Más" },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Accesos rápidos" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] text-center text-xs font-medium md:hidden">
      {mobile.map((s) => (
        <Link key={s.href} href={s.href} aria-current={isActive(path, s.href) ? "page" : undefined}
          className={`py-4 ${isActive(path, s.href) ? "text-acc" : "text-mut"}`}>
          {s.label}
        </Link>
      ))}
    </nav>
  );
}
