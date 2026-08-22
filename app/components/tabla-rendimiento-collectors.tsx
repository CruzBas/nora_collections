'use client'
import { RendimientoCollector } from "@/app/components/types";

interface TablaRendimientoCollectorsProps {
  rendimiento: RendimientoCollector[];
  onVerDetalle: (collector: RendimientoCollector) => void;
}

export default function TablaRendimientoCollectors({ rendimiento, onVerDetalle }: TablaRendimientoCollectorsProps) {
  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(val);

  return (
    <section className="bg-white border border-zinc-200/80 rounded-xl shadow-sm overflow-hidden">
      <div className="p-6 border-b border-zinc-200">
        <h3 className="text-base font-bold text-zinc-900">Rendimiento por collector</h3>
        <p className="text-xs text-zinc-500 mt-1">Cartera, recuperación y facturas subidas de cada collector.</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50/50 border-b border-zinc-200 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
              <th className="py-4 px-6">Collector</th>
              <th className="py-4 px-6 text-center">Cuentas</th>
              <th className="py-4 px-6">Monto cartera</th>
              <th className="py-4 px-6">Monto recuperado</th>
              <th className="py-4 px-6 text-center">Riesgo crítico</th>
              <th className="py-4 px-6 text-center">Acuerdos activos</th>
              <th className="py-4 px-6 text-center">Facturas</th>
              <th className="py-4 px-6"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rendimiento.length > 0 ? (
              rendimiento.map((r) => (
                <tr key={r.collectorId} className="hover:bg-zinc-50/30 transition-colors">
                  <td className="py-4 px-6 text-sm font-semibold text-zinc-800">{r.nombre || r.email}</td>
                  <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">{r.totalCuentas}</td>
                  <td className="py-4 px-6 text-sm font-semibold text-zinc-900">{formatCurrency(r.montoCartera)}</td>
                  <td className="py-4 px-6 text-sm font-semibold text-emerald-600">{formatCurrency(r.montoRecuperado)}</td>
                  <td className="py-4 px-6 text-center">
                    <span className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${r.cuentasRiesgo > 0 ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-700"
                      }`}>
                      {r.cuentasRiesgo}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">{r.acuerdosActivos}</td>
                  <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">{r.facturasSubidas}</td>
                  <td className="py-4 px-6 text-right">
                    <button
                      onClick={() => onVerDetalle(r)}
                      className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                    >
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className="py-8 text-center text-sm text-zinc-400 font-medium">
                  Todavía no hay collectors con actividad para reportar.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
