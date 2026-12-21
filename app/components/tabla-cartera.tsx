'use client'
import { useState } from "react";
import { CuentaCartera, EstadoCuenta } from "@/app/components/types";
import ModalHistorialPagos from "./modal-historial-pagos";


// Props de la tabla de cartera prioritaria
interface TablaCarteraProps {
  cuentas: CuentaCartera[];
  estados: EstadoCuenta[];
  onCambiarEstado: (id: string, estado: string) => void;
  onActualizarCuenta?: (id: string, updates: Partial<CuentaCartera>) => void;
}









export default function TablaCartera({
  cuentas,
  estados,
  onCambiarEstado,
  onActualizarCuenta,
}: TablaCarteraProps) {
  const [cuentaSeleccionada, setCuentaSeleccionada] = useState<CuentaCartera | null>(null);

  return (
    <>
    <section className="bg-white border border-nora-line rounded-xl shadow-sm lg:col-span-2 overflow-hidden">
      {/* Encabezado de la sección con enlace a vista completa */}
      <div className="p-6 border-b border-nora-line flex items-center justify-between">
        <h3 className="text-base font-semibold text-zinc-900">Cartera Prioritaria</h3>

      </div>

      {/* Tabla interactiva de cuentas */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50/50 border-b border-nora-line text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
              <th className="py-4 px-6">Pagos</th>
              <th className="py-4 px-6">Cliente</th>
              <th className="py-4 px-6">Saldo de deuda</th>
              <th className="py-4 px-6 text-center">Días Mora</th>
              <th className="py-4 px-6">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {cuentas.length > 0 ? (
              cuentas.map((cuenta) => (
                <tr key={cuenta.id} className="hover:bg-zinc-50/30 transition-colors">
                  <td className="py-4 px-6 text-sm font-semibold text-zinc-900">
                    <button
                      onClick={() => setCuentaSeleccionada(cuenta)}
                      className="text-nora-blue hover:text-nora-blue-hover font-semibold transition-colors cursor-pointer"
                    >
                      Ver historial de pagos
                    </button>
                  </td>

                  {/* Columna de cliente con último pago registrado y teléfono */}
                  <td className="py-4 px-6">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-semibold text-zinc-800">{cuenta.cliente}</span>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400 font-medium">
                        {cuenta.telefono && (
                          <a
                            href={`tel:${cuenta.telefono}`}
                            className="text-nora-blue hover:text-nora-blue-hover hover:underline font-semibold"
                            title="Llamar al cliente"
                          >
                            📞 {cuenta.telefono}
                          </a>
                        )}
                        <span>Últ. pago: {cuenta.ultPago}</span>
                      </div>
                    </div>
                  </td>

                  <td className="py-4 px-6 text-sm font-semibold text-zinc-900">
                    {cuenta.saldoVencido}
                  </td>

                  {/* Etiqueta de días mora con color según severidad */}
                  <td className="py-4 px-6 text-center">
                    <span
                      className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        Number(cuenta.saldoVencido) === 0
                          ? "bg-emerald-50 text-emerald-700"
                          : cuenta.diasMora >= 90
                          ? "bg-rose-50 text-rose-600"
                          : cuenta.diasMora >= 60
                          ? "bg-amber-50 text-amber-600"
                          : cuenta.diasMora >= 30
                          ? "bg-blue-50 text-nora-blue"
                          : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {Number(cuenta.saldoVencido) === 0 ? "Al día" : `${cuenta.diasMora}+`}
                    </span>
                  </td>

                  {/* Estado de la cuenta (catálogo estados_cuenta) */}
                  <td className="py-4 px-6">
                    <select
                      value={cuenta.estado}
                      onChange={(e) => onCambiarEstado(cuenta.id, e.target.value)}
                      className="w-full rounded-lg border border-nora-line bg-white px-3 py-2 text-xs font-semibold text-zinc-700 focus:outline-none focus:ring-2 focus:ring-nora-blue"
                    >
                      {/* El estado actual se muestra aunque un admin lo haya desactivado */}
                      {!estados.some((e) => e.clave === cuenta.estado) && (
                        <option value={cuenta.estado}>{cuenta.estadoNombre}</option>
                      )}
                      {estados.map((estado) => (
                        <option key={estado.clave} value={estado.clave}>
                          {estado.nombre}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))
            ) : (
              // Mensaje de estado vacío cuando no hay resultados de búsqueda
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-zinc-400 font-medium">
                  No se encontraron cuentas asociadas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
    {cuentaSeleccionada && (
      <ModalHistorialPagos
        cuenta={cuentaSeleccionada}
        onClose={() => setCuentaSeleccionada(null)}
        onActualizarCuenta={(id, updates) => {
          setCuentaSeleccionada((prev) =>
            prev && prev.id === id ? { ...prev, ...updates } : prev
          );
          onActualizarCuenta?.(id, updates);
        }}
      />
    )}
    </>
  );
}
