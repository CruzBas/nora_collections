"use client"

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import Card from "@/app/components/card";
import TablaRendimientoCollectors from "@/app/components/tabla-rendimiento-collectors";
import ModalDetalleCollector from "@/app/components/modal-detalle-collector";
import { RendimientoCollector } from "@/app/components/types";
import { fetchRendimientoCollectors, fetchMetricasAdmin, MetricasAdmin } from "@/lib/appdata";
import { formatColones } from "@/lib/formato";
import Link from "next/link";
import BotonEmpezar from "@/app/components/boton-empezar";
import { contarDatosPorCompletar } from "@/lib/gestion";
import { fetchClientes } from "@/lib/clientes";
import { TRAMOS, fetchTramos } from "@/lib/pagos";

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
  const [faltantes, setFaltantes] = useState({ sinTelefono: 0, sinCorreo: 0, sinCollector: 0, sinVencimiento: 0 });
  const [clientesSinComision, setClientesSinComision] = useState<string[]>([]);

  useEffect(() => {
    const cargar = async () => {
      const [rendimientoData, metricasData, faltantesData] = await Promise.all([
        fetchRendimientoCollectors(),
        fetchMetricasAdmin(),
        contarDatosPorCompletar(),
      ]);
      setFaltantes(faltantesData);
      const [clientes, tramos] = await Promise.all([fetchClientes(true), fetchTramos()]);
      setClientesSinComision(
        clientes.filter((c) => tramos.filter((t) => t.clienteId === c.id).length < TRAMOS.length).map((c) => c.nombre)
      );
      setRendimiento(rendimientoData);
      setMetricas(metricasData);
      setCargando(false);
    };
    cargar();
  }, []);

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Resumen General" />
      <main className="p-4 md:p-8 flex flex-col flex-1 gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">Panel de administrador</h1>
            <h3 className="text-md text-zinc-900">Visión general de toda la operación de cobranza.</h3>
          </div>
          <BotonEmpezar />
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

            {(faltantes.sinTelefono > 0 || faltantes.sinCorreo > 0 || faltantes.sinCollector > 0 || faltantes.sinVencimiento > 0 || clientesSinComision.length > 0) && (
              <section className="bg-white border border-amber-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900">Datos por completar</h2>
                  <ul className="text-sm text-zinc-700 mt-1 flex flex-wrap gap-x-5 gap-y-1">
                    {faltantes.sinTelefono > 0 && <li>{faltantes.sinTelefono} sin teléfono</li>}
                    {faltantes.sinCorreo > 0 && <li>{faltantes.sinCorreo} sin correo</li>}
                    {faltantes.sinCollector > 0 && <li>{faltantes.sinCollector} sin collector asignado</li>}
                    {faltantes.sinVencimiento > 0 && <li>{faltantes.sinVencimiento} sin vencimiento (mora «Sin fecha»)</li>}
                    {clientesSinComision.length > 0 && <li>Sin comisión definida: {clientesSinComision.join(", ")}</li>}
                  </ul>
                </div>
                <div className="flex gap-2">
                  <Link href="/dashboard-admin/completar-datos" className="h-10 px-4 inline-flex items-center rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-sm font-semibold">Completar datos</Link>
                  {clientesSinComision.length > 0 && (
                    <Link href="/dashboard-admin/clientes" className="h-10 px-4 inline-flex items-center rounded-lg border border-nora-line text-sm font-semibold hover:border-nora-blue">Definir comisión</Link>
                  )}
                  {faltantes.sinCollector > 0 && (
                    <Link href="/dashboard-admin/cartera" className="h-10 px-4 inline-flex items-center rounded-lg border border-nora-line text-sm font-semibold hover:border-nora-blue">Asignar cuentas</Link>
                  )}
                </div>
              </section>
            )}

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
