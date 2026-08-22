"use client"

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import NuevaCuentaForm from "@/app/components/nueva-cuenta-form";
import TablaCarteraAdmin from "@/app/components/tabla-cartera-admin";
import { CuentaCartera, Perfil } from "@/app/components/types";
import { fetchTodasCuentas, fetchCollectors, reasignarCuenta } from "@/lib/appdata";

export default function CarteraAdmin() {
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [collectors, setCollectors] = useState<Perfil[]>([]);
  const [cargando, setCargando] = useState(true);

  const cargarDatos = async () => {
    const [cuentasData, collectorsData] = await Promise.all([
      fetchTodasCuentas(),
      fetchCollectors(),
    ]);
    setCuentas(cuentasData);
    setCollectors(collectorsData);
    setCargando(false);
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const handleReasignar = async (cuentaId: string, nuevoCollectorId: string) => {
    // Optimistic update
    setCuentas((prev) =>
      prev.map((c) => (c.id === cuentaId ? { ...c, collectorId: nuevoCollectorId } : c))
    );
    await reasignarCuenta(cuentaId, nuevoCollectorId);
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-slate-50/50 text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Cartera (Admin)" />
      <main className="p-8 flex flex-col flex-1 gap-3">
        <h1 className="text-2xl font-bold text-zinc-900">Gestión de cartera</h1>
        <h3 className="text-md text-zinc-900">
          Da de alta clientes/cuentas y asígnalos a un collector, o reasigna cuentas existentes.
        </h3>

        {cargando ? (
          <p className="text-sm text-zinc-400 mt-6">Cargando cartera...</p>
        ) : collectors.length === 0 ? (
          <p className="text-sm text-amber-600 mt-6 bg-amber-50 border border-amber-200 rounded-lg p-4">
            No hay ningún usuario con rol "collector" todavía. Pide que se registren desde el login,
            o promuévelos desde <span className="font-semibold">Collectors</span> una vez tengan cuenta.
          </p>
        ) : (
          <div className="flex flex-col lg:flex-row gap-4 mt-4 flex-1">
            <NuevaCuentaForm collectors={collectors} onCreada={cargarDatos} />
            <TablaCarteraAdmin cuentas={cuentas} collectors={collectors} onReasignar={handleReasignar} />
          </div>
        )}
      </main>
    </div>
  );
}
