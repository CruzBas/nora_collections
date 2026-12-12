"use client";

import { useState } from "react";
import NavLinks from "@/app/components/nav-links";
import RouteGuard from "@/app/components/route-guard";
import SesionInactividad from "@/app/components/sesion-inactividad";
import { Rol } from "@/app/components/types";

// Estructura de las pantallas con sesión: control de acceso por rol, cierre
// por inactividad, menú lateral en escritorio y menú desplegable en teléfono.
export default function MarcoApp({ rol, children }: { rol: Rol; children: React.ReactNode }) {
  const [menuAbierto, setMenuAbierto] = useState(false);

  return (
    <RouteGuard rolRequerido={rol}>
      <SesionInactividad />
      <div className="flex h-screen flex-col md:flex-row overflow-hidden bg-nora-bg">
        <header className="md:hidden flex flex-none items-center justify-between h-14 px-4 bg-nora-navy text-white">
          <span className="font-semibold tracking-tight">NÖRA Collections</span>
          <button
            type="button"
            onClick={() => setMenuAbierto(true)}
            aria-label="Abrir menú"
            aria-expanded={menuAbierto}
            className="p-2 -mr-2 rounded-lg hover:bg-white/10"
          >
            <span className="material-symbols-outlined">menu</span>
          </button>
        </header>

        <div className="w-[260px] flex-none h-full hidden md:block">
          <NavLinks rol={rol} />
        </div>

        {menuAbierto && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menú">
            <div className="absolute inset-0 bg-zinc-950/50" onClick={() => setMenuAbierto(false)} />
            <div className="relative h-full w-[260px] max-w-[85vw]">
              <NavLinks rol={rol} onNavegar={() => setMenuAbierto(false)} />
            </div>
          </div>
        )}

        <div className="flex-grow min-h-0 overflow-y-auto">{children}</div>
      </div>
    </RouteGuard>
  );
}
