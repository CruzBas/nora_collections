"use client";

import BarraSuperior from "@/app/components/barra-superior";
import BotonEmpezar from "@/app/components/boton-empezar";
import CarteraVista from "@/app/components/cartera-vista";

export default function Cartera() {
  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Cartera" />
      <main className="p-4 md:p-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">Cartera</h1>
            <p className="text-sm text-zinc-600">Filtra las cuentas, cambia estados en grupo y abre el perfil de cada deudor.</p>
          </div>
          <BotonEmpezar />
        </div>
        <CarteraVista esAdmin={false} />
      </main>
    </div>
  );
}
