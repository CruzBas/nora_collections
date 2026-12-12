'use client'
import { RendimientoCollector } from "@/app/components/types";
import { formatMonto } from "@/lib/formato";

interface TablaRendimientoCollectorsProps {
  rendimiento: RendimientoCollector[];
  onVerDetalle: (collector: RendimientoCollector) => void;
}

export default function TablaRendimientoCollectors({ rendimiento, onVerDetalle }: TablaRendimientoCollectorsProps) {

  return (
    <section className="bg-white border border-nora-line rounded-xl shadow-sm overflow-hidden">
      <div className="p-6 border-b border-nora-line">
        <h3 className="text-base font-semibold text-zinc-900">Rendimiento por collector</h3>
        <p className="text-xs text-zinc-500 mt-1">Cartera, recuperado (lo cobrado, incluido el interés de acuerdos) y facturas subidas de cada collector, por moneda.</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50/50 border-b border-nora-line text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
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
                <tr key={`${r.collectorId}-${r.moneda}`} className="hover:bg-zinc-50/30 transition-colors">
                  <td className="py-4 px-6 text-sm font-semibold text-zinc-800">
                    {r.nombre || r.email}
                    {rendimiento.some((x) => x.collectorId === r.collectorId && x.moneda !== r.moneda) && (
                      <span className="ml-2 text-[11px] font-medium text-zinc-500">{r.moneda}</span>
                    )}
                  </td>
                  <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">{r.totalCuentas}</td>
                  <td className="py-4 px-6 text-sm font-semibold text-zinc-900">{formatMonto(r.montoCartera, r.moneda)}</td>
                  <td className="py-4 px-6 text-sm font-semibold text-emerald-600">{formatMonto(r.montoRecuperado, r.moneda)}</td>
                  <td className="py-4 px-6 text-center">
                    <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${r.cuentasRiesgo > 0 ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-700"
                      }`}>
                      {r.cuentasRiesgo}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">{r.acuerdosActivos}</td>
                  <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">{r.facturasSubidas}</td>
                  <td className="py-4 px-6 text-right">
                    <button
                      onClick={() => onVerDetalle(r)}
                      className="text-xs font-semibold text-nora-blue hover:text-nora-blue-hover transition-colors"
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
