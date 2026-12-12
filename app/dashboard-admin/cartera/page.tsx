"use client";

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import BotonEmpezar from "@/app/components/boton-empezar";
import CarteraVista from "@/app/components/cartera-vista";
import NuevaCuentaForm from "@/app/components/nueva-cuenta-form";
import ImportarCSV from "@/app/components/importar-csv";
import { CuentaCartera, Perfil } from "@/app/components/types";
import { fetchCollectors } from "@/lib/appdata";

export default function CarteraAdmin() {
  const [collectors, setCollectors] = useState<Perfil[]>([]);
  const [editando, setEditando] = useState<CuentaCartera | null>(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [mostrarCSV, setMostrarCSV] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    fetchCollectors().then(setCollectors);
  }, []);

  const cerrarFormulario = () => {
    setMostrarFormulario(false);
    setEditando(null);
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Cartera" />
      <main className="p-4 md:p-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">Cartera</h1>
            <p className="text-sm text-zinc-600">Filtra, cambia estados en grupo, asigna collectors y abre el perfil de cada deudor.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BotonEmpezar />
            <button
              type="button"
              onClick={() => setMostrarCSV((v) => !v)}
              className="h-11 px-4 rounded-lg border border-nora-line bg-white text-sm font-semibold hover:border-nora-blue"
            >
              Cargar CSV
            </button>
            <button
              type="button"
              onClick={() => { setEditando(null); setMostrarFormulario((v) => !v); }}
              className="h-11 px-4 rounded-lg border border-nora-line bg-white text-sm font-semibold hover:border-nora-blue"
            >
              {mostrarFormulario && !editando ? "Cerrar" : "Nueva cuenta"}
            </button>
          </div>
        </div>

        {mostrarCSV && <ImportarCSV onListo={() => setVersion((v) => v + 1)} onCerrar={() => setMostrarCSV(false)} />}

        {(mostrarFormulario || editando) && (
          <NuevaCuentaForm
            key={editando?.id ?? "nueva"}
            collectors={collectors}
            cuentaParaEditar={editando}
            onCreada={() => setVersion((v) => v + 1)}
            onCancelarEdicion={cerrarFormulario}
          />
        )}

        <CarteraVista
          esAdmin
          version={version}
          onEditar={(c) => { setEditando(c); setMostrarFormulario(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        />
      </main>
    </div>
  );
}
