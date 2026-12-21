"use client"

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import Card from "@/app/components/card";
import TablaRendimientoCollectors from "@/app/components/tabla-rendimiento-collectors";
import ModalDetalleCollector from "@/app/components/modal-detalle-collector";
import { RendimientoCollector } from "@/app/components/types";
import { fetchRendimientoCollectors, fetchMetricasAdmin, MetricasAdmin } from "@/lib/appdata";
import { formatColones } from "@/lib/formato";

export default function DashboardAdmin() {
  const [rendimiento, setRendimiento] = useState<RendimientoCollector[]>([]);
  const [metricas, setMetricas] = useState<MetricasAdmin>({
    totalCollectors: 0,
    totalCuentas: 0,
    montoCartera: 0,
    montoRecuperado: 0,
    cuentasRiesgo: 0,
  });
  const [cargando, setCargando] = useState(true);
  const [collectorDetalle, setCollectorDetalle] = useState<RendimientoCollector | null>(null);

  useEffect(() => {
    const cargar = async () => {
      const [rendimientoData, metricasData] = await Promise.all([
        fetchRendimientoCollectors(),
        fetchMetricasAdmin(),
      ]);
      setRendimiento(rendimientoData);
      setMetricas(metricasData);
      setCargando(false);
    };
    cargar();
  }, []);

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Resumen General" />
      <main className="p-8 flex flex-col flex-1 gap-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Panel de administrador</h1>
          <h3 className="text-md text-zinc-900">Visión general de toda la operación de cobranza.</h3>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : (
          <>
            <div className="flex flex-row flex-wrap gap-6">
              <Card title="Collectors activos" value={metricas.totalCollectors} icon="groups" footer="" iconFooter="" color="blue" />
              <Card title="Cuentas en cartera" value={metricas.totalCuentas} icon="wallet" footer="" iconFooter="" color="blue" />
              <Card title="Monto en cartera" value={formatColones(metricas.montoCartera)} icon="account_balance" footer="" iconFooter="" color="blue" />
              <Card title="Monto recuperado" value={formatColones(metricas.montoRecuperado)} icon="payments" footer="" iconFooter="" color="green" />
              <Card title="Cuentas en riesgo" value={metricas.cuentasRiesgo} icon="warning" footer="" iconFooter="" color="red" />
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
