"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { fetchColaDelDia } from "@/lib/gestion";
import { rutaCuenta } from "@/lib/rutas";

// «Empezar a gestionar»: abre la primera cuenta de la cola del día.
export default function BotonEmpezar() {
  const router = useRouter();
  const pathname = usePathname();
  const [buscando, setBuscando] = useState(false);
  const [vacia, setVacia] = useState(false);

  const empezar = async () => {
    setBuscando(true);
    const cola = await fetchColaDelDia();
    setBuscando(false);
    if (cola.length === 0) {
      setVacia(true);
      return;
    }
    router.push(rutaCuenta(pathname, cola[0]));
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={empezar}
        disabled={buscando}
        className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/60 text-white text-sm font-semibold"
      >
        <span className="material-symbols-outlined text-base">play_arrow</span>
        {buscando ? "Buscando..." : "Empezar a gestionar"}
      </button>
      {vacia && <span role="status" className="text-xs text-zinc-600">No quedan cuentas pendientes por hoy.</span>}
    </div>
  );
}
