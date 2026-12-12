'use client'
import { useEffect, useState } from "react";
import { CuentaCartera, HistorialPago, RendimientoCollector } from "@/app/components/types";
import { fetchCuentasCartera, fetchHistorialPorUsuario } from "@/lib/appdata";
import { formatFecha, formatMonto } from "@/lib/formato";
import { textoMora } from "@/lib/pagos";

interface ModalDetalleCollectorProps {
  collector: RendimientoCollector;
  onClose: () => void;
}

export default function ModalDetalleCollector({ collector, onClose }: ModalDetalleCollectorProps) {
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [facturas, setFacturas] = useState<HistorialPago[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const cargar = async () => {
      setCargando(true);
      const [cuentasData, historialData] = await Promise.all([
        fetchCuentasCartera(collector.collectorId),
        fetchHistorialPorUsuario(collector.collectorId),
      ]);
      setCuentas(cuentasData);
      setFacturas(historialData.filter((h) => h.facturaUrl));
      setCargando(false);
    };
    cargar();
  }, [collector.collectorId]);


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-zinc-950/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-4xl bg-white border border-nora-line shadow-2xl rounded-2xl overflow-hidden flex flex-col md:flex-row max-h-[85vh] z-10">
        {/* Columna: clientes en cartera */}
        <div className="w-full md:w-1/2 p-6 border-b md:border-b-0 md:border-r border-zinc-100 flex flex-col overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Collector</span>
              <h2 className="text-lg font-semibold text-zinc-900">{collector.nombre || collector.email}</h2>
            </div>
            <button onClick={onClose} className="text-zinc-400 hover:text-zinc-600 md:hidden" aria-label="Cerrar">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          <h3 className="text-xs font-semibold text-zinc-800 uppercase tracking-wide border-b border-zinc-100 pb-2 mb-3">
            Clientes en cartera ({cuentas.length})
          </h3>

          {cargando ? (
            <p className="text-xs text-zinc-400">Cargando...</p>
          ) : cuentas.length === 0 ? (
            <p className="text-xs text-zinc-400">Este collector no tiene cuentas asignadas.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {cuentas.map((c) => (
                <div key={c.id} className="bg-nora-bg border border-zinc-100 rounded-lg p-3 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-zinc-800">{c.cliente}</span>
                    <span className="text-[10px] text-zinc-400">{c.estadoNombre} · mora {textoMora(c.vencimientoPendiente)}</span>
                  </div>
                  <span className="text-sm font-semibold text-rose-600">{formatMonto(c.saldoVencido, c.moneda)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Columna: facturas subidas */}
        <div className="w-full md:w-1/2 p-6 bg-zinc-50/50 flex flex-col overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-zinc-900">Facturas subidas ({facturas.length})</h3>
            <button onClick={onClose} className="hidden md:flex text-zinc-400 hover:text-zinc-600" aria-label="Cerrar">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          {cargando ? (
            <p className="text-xs text-zinc-400">Cargando...</p>
          ) : facturas.length === 0 ? (
            <p className="text-xs text-zinc-400">Este collector no ha subido comprobantes todavía.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {facturas.map((f) => (
                <div key={f.id} className="bg-white border border-nora-line rounded-lg p-3 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-zinc-800">{formatMonto(f.monto, f.moneda)}</span>
                    <span className="text-[10px] text-zinc-400">{formatFecha(f.fechaPago)}{f.anulado ? " · anulado" : ""}</span>
                  </div>
                  <a
                    href={f.facturaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-semibold text-nora-blue hover:text-nora-blue-hover bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-all"
                  >
                    Ver factura
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
