"use client";

import { useEffect, useState } from "react";
import { PortalResumen } from "@/app/components/types";
import { fetchPortalResumen } from "@/lib/clientes";
import { formatFechaHora, formatMonto } from "@/lib/formato";

const porcentaje = (parte: number, total: number) =>
  total > 0 ? `${new Intl.NumberFormat("es-CR", { maximumFractionDigits: 1 }).format((parte / total) * 100)}%` : "0%";

// Resumen de cartera de un cliente: solo totales, nunca la lista de cuentas.
// Sin clienteId muestra el del usuario cliente; un admin puede pasar uno.
export default function PortalResumenVista({ clienteId }: { clienteId?: string }) {
  const [resumen, setResumen] = useState<PortalResumen | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPortalResumen(clienteId).then(({ data, error }) => {
      if (error) setError("No se pudo cargar el resumen. Intenta de nuevo más tarde.");
      setResumen(data);
    });
  }, [clienteId]);

  if (error) return <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>;
  if (!resumen) return <p className="text-sm text-zinc-400">Cargando resumen...</p>;

  const monedas = resumen.monedas.length > 0 ? resumen.monedas : [{ moneda: "CRC", total: 0, cuentas: 0, negociacionMonto: 0, negociacionCuentas: 0 }];
  const variasMonedas = new Set(resumen.porEstado.map((e) => e.moneda)).size > 1;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">{resumen.cliente}</h1>
        <p className="text-sm text-zinc-600">Resumen de la cartera asignada a NÖRA · Actualizado {formatFechaHora(resumen.actualizado)}</p>
      </div>

      {monedas.map((m) => (
        <div key={m.moneda} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="bg-nora-surface text-white rounded-xl p-6">
            <h2 className="text-sm font-medium text-nora-sky">Total en cartera{monedas.length > 1 ? ` (${m.moneda})` : ""}</h2>
            <p className="text-3xl font-semibold mt-2">{formatMonto(m.total, m.moneda)}</p>
            <p className="text-sm text-zinc-300 mt-1">{m.cuentas} cuenta(s) activa(s)</p>
          </section>
          <section className="bg-white border border-nora-line rounded-xl p-6">
            <h2 className="text-sm font-medium text-zinc-600">En negociación{monedas.length > 1 ? ` (${m.moneda})` : ""}</h2>
            <p className="text-3xl font-semibold text-zinc-900 mt-2">{formatMonto(m.negociacionMonto, m.moneda)}</p>
            <p className="text-sm text-zinc-600 mt-1">
              {porcentaje(m.negociacionMonto, m.total)} de la cartera · {m.negociacionCuentas} cuenta(s)
            </p>
          </section>
        </div>
      ))}

      <section className="bg-white border border-nora-line rounded-xl overflow-hidden">
        <h2 className="text-base font-semibold text-zinc-900 p-5 border-b border-nora-line">Cartera por estado</h2>
        {resumen.porEstado.length === 0 ? (
          <p className="p-5 text-sm text-zinc-600">Todavía no hay cuentas.</p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                <th className="py-3 px-5">Estado</th>
                <th className="py-3 px-5 text-right">Cuentas</th>
                <th className="py-3 px-5 text-right">Monto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {resumen.porEstado.map((e) => (
                <tr key={`${e.estado}-${e.moneda}`}>
                  <td className="py-3 px-5 text-sm text-zinc-800">{e.nombre}{variasMonedas ? ` (${e.moneda})` : ""}</td>
                  <td className="py-3 px-5 text-sm text-zinc-800 text-right">{e.cuentas}</td>
                  <td className="py-3 px-5 text-sm font-semibold text-zinc-900 text-right whitespace-nowrap">{formatMonto(e.monto, e.moneda)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
