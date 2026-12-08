"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { avisarFichas } from "@/components/Fichas";
import { accionReclamarMision } from "@/lib/misiones/acciones";

export function Reclamar({ misionId, fichas }: { misionId: string; fichas: number }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState("");

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendiente}
        onClick={() =>
          empezar(async () => {
            setError("");
            const r = await accionReclamarMision(misionId);
            if (r.ok) {
              avisarFichas();
              router.refresh();
            } else setError(r.error);
          })
        }
        className="h-10 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60"
      >
        {pendiente ? "Reclamando…" : `Reclamar +${fichas}`}
      </button>
      {error && <p role="alert" className="text-xs text-mut">{error}</p>}
    </div>
  );
}
