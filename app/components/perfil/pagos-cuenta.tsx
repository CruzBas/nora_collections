"use client";

import { useCallback, useEffect, useState } from "react";
import { HistorialPago } from "@/app/components/types";
import { abrirArchivo } from "@/lib/appdata";
import { ComisionPago, anularPago, fetchAplicaciones, fetchComisiones, nombreMetodo, nombreTramo } from "@/lib/pagos";
import { formatFecha, formatMonto } from "@/lib/formato";

interface Props {
  pagos: HistorialPago[];
  esAdmin: boolean;
  nombreUsuario: (id: string | null) => string;
  onCambio: () => void;
}

// Pagos de la cuenta con sus facturas aplicadas. La comisión solo se pide
// (y el servidor solo la entrega) cuando quien mira es admin.
export default function PagosCuenta({ pagos, esAdmin, nombreUsuario, onCambio }: Props) {
  const [aplicaciones, setAplicaciones] = useState<Awaited<ReturnType<typeof fetchAplicaciones>>>([]);
  const [comisiones, setComisiones] = useState<Map<string, ComisionPago>>(new Map());
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    const ids = pagos.map((p) => p.id);
    return Promise.all([fetchAplicaciones(ids), esAdmin ? fetchComisiones(ids) : Promise.resolve(new Map<string, ComisionPago>())]).then(
      ([a, c]) => {
        setAplicaciones(a);
        setComisiones(c);
      }
    );
  }, [pagos, esAdmin]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const anular = async (p: HistorialPago) => {
    const motivo = window.prompt(`Motivo para anular el pago de ${formatMonto(p.monto, p.moneda)} del ${formatFecha(p.fechaPago)}:`);
    if (motivo === null) return;
    setError(null);
    const { error } = await anularPago(p.id, motivo);
    if (error) return setError(`No se anuló: ${error.message}`);
    onCambio();
  };

  const abrir = async (ruta: string) => {
    const { error } = await abrirArchivo("facturas", ruta);
    if (error) setError(`No se pudo abrir el comprobante: ${error.message}`);
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-3">
      <h2 className="text-base font-semibold text-zinc-900">Pagos</h2>
      {error && <p role="alert" className="text-xs font-medium p-3 rounded-lg border bg-red-50 text-red-700 border-red-200">{error}</p>}
      {pagos.length === 0 ? (
        <p className="text-sm text-zinc-500">Sin pagos registrados.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-100">
          {pagos.map((p) => {
            const facturas = aplicaciones.filter((a) => a.pagoId === p.id);
            const comision = comisiones.get(p.id);
            return (
              <li key={p.id} className={`py-3 flex flex-col gap-1 ${p.anulado ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-sm font-semibold text-zinc-900 ${p.anulado ? "line-through" : ""}`}>
                    {formatMonto(p.monto, p.moneda)} · {formatFecha(p.fechaPago)}
                    {p.montoInteres > 0 && <span className="ml-2 text-xs font-normal text-zinc-500">incluye interés {formatMonto(p.montoInteres, p.moneda)}</span>}
                  </span>
                  <div className="flex items-center gap-3">
                    {p.facturaUrl && (
                      <button type="button" onClick={() => abrir(p.facturaUrl!)} className="text-xs font-semibold text-nora-blue hover:underline">Comprobante</button>
                    )}
                    {esAdmin && !p.anulado && (
                      <button type="button" onClick={() => anular(p)} className="text-xs font-semibold text-red-700 hover:underline">Anular</button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-zinc-600">
                  {nombreMetodo(p.metodo)}{p.referencia ? ` · Ref. ${p.referencia}` : ""} · Registró {nombreUsuario(p.userId)}
                </p>
                {facturas.length > 0 && (
                  <p className="text-xs text-zinc-500">
                    Aplicado a: {facturas.map((f) => `${f.numero === "SALDO-INICIAL" ? "saldo inicial" : f.numero} (${formatMonto(f.monto, p.moneda)})`).join(", ")}
                  </p>
                )}
                {p.anulado && <p className="text-xs font-medium text-red-700">Anulado: {p.motivoAnulacion}</p>}
                {esAdmin && comision && !p.anulado && (
                  <p className="text-xs text-zinc-700">
                    Comisión: {formatMonto(comision.monto, p.moneda)}
                    {comision.porDefinir && <span className="text-amber-700"> · parte por definir</span>}
                    {" · "}
                    {comision.detalle.map((d) => (d.tasa !== null ? `${nombreTramo(d.tramo)} ${d.tasa}%` : d.motivo === "sin_vencimiento" ? "sin vencimiento" : `${nombreTramo(d.tramo)} sin tasa`)).join(", ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
