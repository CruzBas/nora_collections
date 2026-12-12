"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CuentaCartera } from "@/app/components/types";
import { buscarCuentas } from "@/lib/gestion";
import { rutaCuenta } from "@/lib/rutas";
import { formatMonto } from "@/lib/formato";

interface BarraSuperiorProps {
  pantalla: string;
}

// Barra superior con el nombre de la pantalla y el buscador de deudores
// (por nombre, cédula, teléfono o correo), que abre su perfil.
export default function BarraSuperior({ pantalla }: BarraSuperiorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<CuentaCartera[]>([]);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const esStaff = pathname.startsWith("/dashboard-");

  useEffect(() => {
    if (!esStaff) return;
    const t = window.setTimeout(() => {
      buscarCuentas(texto).then((r) => {
        setResultados(r);
        setAbierto(true);
      });
    }, 250);
    return () => window.clearTimeout(t);
  }, [texto, esStaff]);

  useEffect(() => {
    const cerrar = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);

  const abrir = (id: string) => {
    setTexto("");
    setAbierto(false);
    router.push(rutaCuenta(pathname, id));
  };

  return (
    <header className="min-h-16 w-full bg-white border-b border-nora-line px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
      <h1 className="text-xl font-semibold text-nora-navy tracking-tight">{pantalla}</h1>

      {esStaff && (
        <div ref={caja} className="relative w-full sm:w-80">
          <span className="material-symbols-outlined text-base text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden>search</span>
          <input
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onFocus={() => texto.length >= 2 && setAbierto(true)}
            placeholder="Buscar deudor, cédula o teléfono"
            aria-label="Buscar deudor"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-nora-line bg-nora-bg text-sm outline-none focus:border-nora-blue focus:bg-white"
          />
          {abierto && texto.trim().length >= 2 && (
            <ul className="absolute z-40 mt-1 w-full bg-white border border-nora-line rounded-lg shadow-lg overflow-hidden" role="listbox">
              {resultados.length === 0 ? (
                <li className="px-3 py-2 text-sm text-zinc-500">Sin resultados</li>
              ) : (
                resultados.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => abrir(c.id)}
                      className="w-full text-left px-3 py-2 hover:bg-nora-bg flex items-center justify-between gap-2"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-zinc-900 truncate">{c.cliente}</span>
                        <span className="block text-xs text-zinc-500">{c.estadoNombre}{c.cedula ? ` · ${c.cedula}` : ""}</span>
                      </span>
                      <span className="text-xs font-semibold text-zinc-700 whitespace-nowrap">{formatMonto(c.saldoVencido, c.moneda)}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
    </header>
  );
}
