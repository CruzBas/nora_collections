"use client";

import { use } from "react";
import Link from "next/link";
import BarraSuperior from "@/app/components/barra-superior";
import PortalResumenVista from "@/app/components/portal-resumen";

// Vista previa del portal tal como lo ve el cliente.
export default function VistaPortal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Vista del portal" />
      <main className="p-4 md:p-8 max-w-5xl flex flex-col gap-4">
        <Link href="/dashboard-admin/clientes" className="text-sm text-nora-blue hover:underline self-start">← Volver a clientes</Link>
        <p className="text-xs text-zinc-600 bg-white border border-nora-line rounded-lg p-3">Así ve el cliente su portal. Solo recibe estos totales, nunca la lista de cuentas.</p>
        <PortalResumenVista clienteId={id} />
      </main>
    </div>
  );
}
