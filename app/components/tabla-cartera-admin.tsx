'use client'
import { useMemo, useState } from "react";
import { CuentaCartera, Perfil } from "@/app/components/types";

interface TablaCarteraAdminProps {
  cuentas: CuentaCartera[];
  collectors: Perfil[];
  onReasignar: (cuentaId: string, nuevoCollectorId: string) => void;
}

export default function TablaCarteraAdmin({ cuentas, collectors, onReasignar }: TablaCarteraAdminProps) {
  const [filtroCollector, setFiltroCollector] = useState("todos");

  const collectorPorId = useMemo(() => {
    const mapa = new Map<string, Perfil>();
    collectors.forEach((c) => mapa.set(c.id, c));
    return mapa;
  }, [collectors]);

  const cuentasFiltradas = filtroCollector === "todos"
    ? cuentas
    : cuentas.filter((c) => c.collectorId === filtroCollector);

  return (
    <section className="bg-white border border-zinc-200/80 rounded-xl shadow-sm flex-1 overflow-hidden">
      <div className="p-6 border-b border-zinc-200 flex items-center justify-between gap-4">
        <h3 className="text-base font-bold text-zinc-900">Cartera completa</h3>
        <select
          value={filtroCollector}
          onChange={(e) => setFiltroCollector(e.target.value)}
          className="h-9 px-3 border border-zinc-200 rounded-lg bg-zinc-50 text-xs font-semibold text-zinc-700"
        >
          <option value="todos">Todos los collectors</option>
          {collectors.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre || c.email}</option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50/50 border-b border-zinc-200 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
              <th className="py-4 px-6">Cliente</th>
              <th className="py-4 px-6">Saldo vencido</th>
              <th className="py-4 px-6 text-center">Días mora</th>
              <th className="py-4 px-6">Etapa</th>
              <th className="py-4 px-6">Asignado a</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {cuentasFiltradas.length > 0 ? (
              cuentasFiltradas.map((cuenta) => (
                <tr key={cuenta.id} className="hover:bg-zinc-50/30 transition-colors">
                  <td className="py-4 px-6 text-sm font-semibold text-zinc-800">
                    <div className="flex flex-col">
                      <span>{cuenta.cliente}</span>
                      <span className="text-[11px] text-zinc-400 font-medium">Últ. pago: {cuenta.ultPago}</span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-sm font-semibold text-zinc-900">{cuenta.saldoVencido}</td>
                  <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">{cuenta.diasMora}</td>
                  <td className="py-4 px-6 text-sm text-zinc-700">{cuenta.etapa}</td>
                  <td className="py-4 px-6">
                    <select
                      value={cuenta.collectorId ?? ""}
                      onChange={(e) => onReasignar(cuenta.id, e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {!collectorPorId.has(cuenta.collectorId ?? "") && (
                        <option value="" disabled>Sin asignar</option>
                      )}
                      {collectors.map((c) => (
                        <option key={c.id} value={c.id}>{c.nombre || c.email}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-zinc-400 font-medium">
                  No hay cuentas para este filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
