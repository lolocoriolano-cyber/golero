"use client";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  }
  return (
    <button type="button" onClick={toggle} className="h-11 rounded-[10px] border border-line px-4 text-sm hover:text-acc">
      Cambiar tema
    </button>
  );
}
