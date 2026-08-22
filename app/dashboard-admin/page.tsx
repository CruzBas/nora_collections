"use client"

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import Card from "@/app/components/card";
import TablaRendimientoCollectors from "@/app/components/tabla-rendimiento-collectors";
import ModalDetalleCollector from "@/app/components/modal-detalle-collector";
import { RendimientoCollector } from "@/app/components/types";
import { fetchRendimientoCollectors } from "@/lib/appdata";

export default function DashboardAdmin() {
  const [rendimiento, setRendimiento] = useState<RendimientoCollector[]>([]);
  const [cargando, setCargando] = useState(true);
  const [collectorDetalle, setCollectorDetalle] = useState<RendimientoCollector | null>(null);

  useEffect(() => {
    const cargar = async () => {
      setRendimiento(await fetchRendimientoCollectors());
      setCargando(false);
    };
    cargar();
  }, []);

  const totalCollectors = rendimiento.length;
  const totalCuentas = rendimiento.reduce((acc, r) => acc + r.totalCuentas, 0);
  const montoCartera = rendimiento.reduce((acc, r) => acc + r.montoCartera, 0);
  const montoRecuperado = rendimiento.reduce((acc, r) => acc + r.montoRecuperado, 0);
  const cuentasRiesgo = rendimiento.reduce((acc, r) => acc + r.cuentasRiesgo, 0);

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-slate-50/50 text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Resumen General" />
      <main className="p-8 flex flex-col flex-1 gap-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Panel de administrador</h1>
          <h3 className="text-md text-zinc-900">Visión general de toda la operación de cobranza.</h3>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : (
          <>
            <div className="flex flex-row flex-wrap gap-6">
              <Card title="Collectors activos" value={totalCollectors} icon="groups" footer="" iconFooter="" color="blue" />
              <Card title="Cuentas en cartera" value={totalCuentas} icon="wallet" footer="" iconFooter="" color="blue" />
              <Card title="Monto en cartera" value={montoCartera.toFixed(2)} icon="account_balance" footer="" iconFooter="" color="blue" />
              <Card title="Monto recuperado" value={montoRecuperado.toFixed(2)} icon="payments" footer="" iconFooter="" color="green" />
              <Card title="Cuentas en riesgo" value={cuentasRiesgo} icon="warning" footer="" iconFooter="" color="red" />
            </div>

            <TablaRendimientoCollectors
              rendimiento={rendimiento}
              onVerDetalle={(collector) => setCollectorDetalle(collector)}
            />
          </>
        )}
      </main>

      {collectorDetalle && (
        <ModalDetalleCollector collector={collectorDetalle} onClose={() => setCollectorDetalle(null)} />
      )}
    </div>
  );
}
