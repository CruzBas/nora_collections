'use client'
import { useMemo, useState } from "react";
import { CuentaCartera, Perfil } from "@/app/components/types";
import { formatColones } from "@/lib/formato";

interface TablaCarteraAdminProps {
  cuentas: CuentaCartera[];
  collectors: Perfil[];
  onReasignar: (cuentaId: string, nuevoCollectorId: string) => void;
  cuentaSeleccionadaId?: string | null;
  onSeleccionarCuenta?: (cuenta: CuentaCartera) => void;
}

export default function TablaCarteraAdmin({
  cuentas,
  collectors,
  onReasignar,
  cuentaSeleccionadaId,
  onSeleccionarCuenta,
}: TablaCarteraAdminProps) {
  const [filtroCollector, setFiltroCollector] = useState("todos");

  const collectorPorId = useMemo(() => {
    const mapa = new Map<string, Perfil>();
    collectors.forEach((c) => mapa.set(c.id, c));
    return mapa;
  }, [collectors]);

  const sinAsignarCount = useMemo(
    () => cuentas.filter((c) => !c.collectorId).length,
    [cuentas]
  );

  const cuentasFiltradas = useMemo(() => {
    if (filtroCollector === "todos") return cuentas;
    if (filtroCollector === "sin_asignar") return cuentas.filter((c) => !c.collectorId);
    return cuentas.filter((c) => c.collectorId === filtroCollector);
  }, [cuentas, filtroCollector]);

  const exportarCSV = () => {
    if (cuentasFiltradas.length === 0) return;

    const encabezados = ["ID", "Cliente", "Teléfono", "Saldo Vencido (CRC)", "Días Mora", "Estado", "Último Pago", "Cobrador Asignado", "ID Cobrador"];
    
    const filas = cuentasFiltradas.map((c) => {
      const cobrador = c.collectorId ? collectorPorId.get(c.collectorId) : null;
      const nombreCobrador = cobrador ? (cobrador.nombre || cobrador.email) : "Sin asignar";
      
      return [
        `"${c.id}"`,
        `"${(c.cliente || "").replace(/"/g, '""')}"`,
        `"${(c.telefono || "").replace(/"/g, '""')}"`,
        c.saldoVencido ?? 0,
        c.diasMora ?? 0,
        `"${(c.estadoNombre || "").replace(/"/g, '""')}"`,
        `"${c.ultPago || ""}"`,
        `"${nombreCobrador.replace(/"/g, '""')}"`,
        `"${c.collectorId || ""}"`
      ].join(",");
    });

    const csvContent = "\uFEFF" + [encabezados.join(","), ...filas].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const fecha = new Date().toISOString().split("T")[0];
    link.setAttribute("download", `cartera_cuentas_${fecha}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl shadow-sm flex-1 overflow-hidden">
      <div className="p-6 border-b border-nora-line flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-zinc-900">Cartera completa</h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            {cuentas.length} {cuentas.length === 1 ? "cuenta" : "cuentas"} totales ({sinAsignarCount} sin asignar)
            {onSeleccionarCuenta && " — Haz clic en una fila o en 'Editar' para modificarla"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportarCSV}
            disabled={cuentasFiltradas.length === 0}
            className="h-9 px-3 border border-nora-line hover:border-zinc-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 flex items-center gap-1.5 transition-colors"
            title="Descargar lista de cuentas en formato CSV"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Exportar CSV
          </button>
          <select
            value={filtroCollector}
            onChange={(e) => setFiltroCollector(e.target.value)}
            className="h-9 px-3 border border-nora-line rounded-lg bg-zinc-50 text-xs font-semibold text-zinc-700"
          >
            <option value="todos">Todos los collectors ({cuentas.length})</option>
            <option value="sin_asignar">Sin asignar ({sinAsignarCount})</option>
            {collectors.map((c) => {
              const count = cuentas.filter((cta) => cta.collectorId === c.id).length;
              return (
                <option key={c.id} value={c.id}>
                  {c.nombre || c.email} ({count})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50/50 border-b border-nora-line text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
              <th className="py-4 px-6">Cliente</th>
              <th className="py-4 px-6">Saldo vencido</th>
              <th className="py-4 px-6 text-center">Días mora</th>
              <th className="py-4 px-6">Estado</th>
              <th className="py-4 px-6">Asignado a</th>
              <th className="py-4 px-6 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {cuentasFiltradas.length > 0 ? (
              cuentasFiltradas.map((cuenta) => {
                const estaSeleccionada = cuenta.id === cuentaSeleccionadaId;
                return (
                  <tr
                    key={cuenta.id}
                    onClick={() => onSeleccionarCuenta?.(cuenta)}
                    className={`transition-colors cursor-pointer ${
                      estaSeleccionada
                        ? "bg-blue-50/80 hover:bg-blue-50"
                        : "hover:bg-zinc-50/60"
                    }`}
                  >
                    <td className="py-4 px-6 text-sm font-semibold text-zinc-800">
                      <div className="flex flex-col gap-0.5">
                        <span className={estaSeleccionada ? "text-nora-blue-hover font-semibold" : ""}>
                          {cuenta.cliente}
                        </span>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400 font-medium">
                          {cuenta.telefono && (
                            <a
                              href={`tel:${cuenta.telefono}`}
                              onClick={(e) => e.stopPropagation()}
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
                      {formatColones(cuenta.saldoVencido)}
                    </td>
                    <td className="py-4 px-6 text-center text-sm font-semibold text-zinc-700">
                      {cuenta.diasMora}
                    </td>
                    <td className="py-4 px-6 text-sm text-zinc-700">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-700">
                        {cuenta.estadoNombre}
                      </span>
                    </td>
                    <td className="py-4 px-6">
                      <select
                        value={cuenta.collectorId ?? ""}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => onReasignar(cuenta.id, e.target.value)}
                        className={`w-full rounded-lg border px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-nora-blue transition-colors ${
                          cuenta.collectorId
                            ? "border-nora-line bg-white text-zinc-700"
                            : "border-amber-300 bg-amber-50/50 text-amber-800"
                        }`}
                      >
                        <option value="">Sin asignar</option>
                        {collectors.map((c) => (
                          <option key={c.id} value={c.id}>{c.nombre || c.email}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSeleccionarCuenta?.(cuenta);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                          estaSeleccionada
                            ? "bg-nora-blue text-white shadow-sm"
                            : "bg-zinc-100 hover:bg-zinc-200 text-zinc-700"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]">edit</span>
                        {estaSeleccionada ? "Editando" : "Editar"}
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="py-8 text-center text-sm text-zinc-400 font-medium">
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
