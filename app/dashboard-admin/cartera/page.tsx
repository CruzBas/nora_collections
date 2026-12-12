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
  const [cuentaSeleccionada, setCuentaSeleccionada] = useState<CuentaCartera | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargarDatos = async () => {
    const [cuentasData, collectorsData] = await Promise.all([
      fetchTodasCuentas(),
      fetchCollectors(),
    ]);
    setCuentas(cuentasData);
    setCollectors(collectorsData);
    setCargando(false);
    setCuentaSeleccionada((prev) => {
      if (!prev) return null;
      return cuentasData.find((c) => c.id === prev.id) || null;
    });
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const handleReasignar = async (cuentaId: string, nuevoCollectorId: string) => {
    const val = nuevoCollectorId.trim() ? nuevoCollectorId.trim() : null;
    // Optimistic update
    setCuentas((prev) =>
      prev.map((c) => (c.id === cuentaId ? { ...c, collectorId: val } : c))
    );
    setCuentaSeleccionada((prev) =>
      prev && prev.id === cuentaId ? { ...prev, collectorId: val } : prev
    );
    await reasignarCuenta(cuentaId, val);
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Cartera (Admin)" />
      <main className="p-8 flex flex-col flex-1 gap-3">
        <h1 className="text-2xl font-semibold text-zinc-900">Gestión de cartera</h1>
        <h3 className="text-md text-zinc-900">
          Da de alta clientes/cuentas, selecciónalos en la tabla para editarlos en el formulario, reasígnalos o expórtalos en CSV.
        </h3>

        {cargando ? (
          <p className="text-sm text-zinc-400 mt-6">Cargando cartera...</p>
        ) : (
          <>
            {collectors.length === 0 && (
              <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between gap-3 mt-2">
                <div>
                  <span className="font-semibold">Nota: </span>
                  No hay usuarios con rol "collector" registrados todavía. Puedes seguir agregando cuentas en cartera sin asignar y asignarlas cuando se registren los cobradores.
                </div>
              </div>
            )}
            <div className="flex flex-col lg:flex-row gap-4 mt-4 flex-1">
              <NuevaCuentaForm
                collectors={collectors}
                onCreada={cargarDatos}
                cuentaParaEditar={cuentaSeleccionada}
                onCancelarEdicion={() => setCuentaSeleccionada(null)}
              />
              <TablaCarteraAdmin
                cuentas={cuentas}
                collectors={collectors}
                onReasignar={handleReasignar}
                cuentaSeleccionadaId={cuentaSeleccionada?.id}
                onSeleccionarCuenta={(c) =>
                  setCuentaSeleccionada((prev) => (prev?.id === c.id ? null : c))
                }
              />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
