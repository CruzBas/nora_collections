"use client";

import { useState } from "react";
import { Factura, actualizarVencimiento, cargarFacturas, DiferenciaSaldo, textoMora } from "@/lib/pagos";
import { formatMonto } from "@/lib/formato";

interface Props {
  cuentaId: string;
  moneda: string;
  facturas: Factura[];
  esAdmin: boolean;
  onCambio: () => void;
}

const campo = "h-9 px-2 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none";

// Facturas de la cuenta. El equipo completa vencimientos; un admin agrega
// facturas (las reales reemplazan el saldo inicial).
export default function Facturas({ cuentaId, moneda, facturas, esAdmin, onCambio }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [nueva, setNueva] = useState<{ numero: string; vencimiento: string; monto: string } | null>(null);
  const [diferencias, setDiferencias] = useState<DiferenciaSaldo[] | null>(null);

  const guardarVencimiento = async (f: Factura, valor: string) => {
    if ((f.vencimiento ?? "") === valor) return;
    setError(null);
    const { error } = await actualizarVencimiento(f.id, valor || null);
    if (error) setError(`No se guardó el vencimiento: ${error.message}`);
    onCambio();
  };

  const agregar = async (confirmar: boolean) => {
    if (!nueva) return;
    const monto = Number(nueva.monto);
    if (!nueva.numero.trim() || !(monto > 0)) return setError("La factura necesita número y un monto mayor que cero.");
    setError(null);
    const r = await cargarFacturas([{ cuentaId, numero: nueva.numero.trim(), vencimiento: nueva.vencimiento || null, monto }], confirmar);
    if (r.error) return setError(`No se guardó la factura: ${r.error.message}`);
    if (!r.guardado) return setDiferencias(r.diferencias);
    setNueva(null);
    setDiferencias(null);
    onCambio();
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900">Facturas</h2>
        {esAdmin && !nueva && (
          <button type="button" onClick={() => setNueva({ numero: "", vencimiento: "", monto: "" })} className="text-sm font-semibold text-nora-blue hover:underline">
            Agregar factura
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-xs font-medium p-3 rounded-lg border bg-red-50 text-red-700 border-red-200">{error}</p>}

      {facturas.length === 0 ? (
        <p className="text-sm text-zinc-500">Sin facturas.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[480px]">
            <thead>
              <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                <th className="py-2 pr-3">Factura</th>
                <th className="py-2 pr-3">Vencimiento</th>
                <th className="py-2 pr-3">Mora</th>
                <th className="py-2 pr-3 text-right">Monto</th>
                <th className="py-2 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {facturas.map((f) => (
                <tr key={f.id}>
                  <td className="py-2 pr-3 text-sm text-zinc-800">{f.esSaldoInicial ? "Saldo inicial" : f.numero}</td>
                  <td className="py-2 pr-3">
                    <input
                      type="date"
                      defaultValue={f.vencimiento ?? ""}
                      onBlur={(e) => guardarVencimiento(f, e.target.value)}
                      aria-label={`Vencimiento de ${f.esSaldoInicial ? "saldo inicial" : `factura ${f.numero}`}`}
                      className={campo}
                    />
                  </td>
                  <td className={`py-2 pr-3 text-sm ${f.vencimiento ? "text-zinc-800" : "text-amber-700"}`}>{f.saldo > 0 ? textoMora(f.vencimiento) : "Pagada"}</td>
                  <td className="py-2 pr-3 text-sm text-zinc-800 text-right whitespace-nowrap">{formatMonto(f.monto, moneda)}</td>
                  <td className="py-2 text-sm font-semibold text-zinc-900 text-right whitespace-nowrap">{formatMonto(f.saldo, moneda)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {facturas.some((f) => f.esSaldoInicial) && (
        <p className="text-xs text-zinc-500">
          «Saldo inicial» es el saldo cargado antes de tener el detalle de facturas. Al agregar las facturas reales, lo reemplazan.
        </p>
      )}

      {nueva && (
        <div className="border-t border-nora-line pt-3 flex flex-col gap-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-xs text-zinc-600 flex flex-col gap-1">Número<input value={nueva.numero} onChange={(e) => setNueva({ ...nueva, numero: e.target.value })} className={campo} /></label>
            <label className="text-xs text-zinc-600 flex flex-col gap-1">Vencimiento<input type="date" value={nueva.vencimiento} onChange={(e) => setNueva({ ...nueva, vencimiento: e.target.value })} className={campo} /></label>
            <label className="text-xs text-zinc-600 flex flex-col gap-1">Monto ({moneda})<input type="number" min="0.01" step="0.01" value={nueva.monto} onChange={(e) => setNueva({ ...nueva, monto: e.target.value })} className={campo} /></label>
          </div>
          {diferencias && diferencias.length > 0 && (
            <div role="alert" className="text-xs p-3 rounded-lg border bg-amber-50 text-amber-900 border-amber-200">
              {diferencias.map((d) => (
                <p key={d.cuentaId}>
                  El saldo cambia de {formatMonto(d.saldoActual, moneda)} a {formatMonto(d.saldoNuevo, moneda)}. ¿Confirmas la diferencia de {formatMonto(d.saldoNuevo - d.saldoActual, moneda)}?
                </p>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setNueva(null); setDiferencias(null); }} className="h-9 px-3 rounded-lg border border-nora-line text-sm font-semibold">Cancelar</button>
            {diferencias && diferencias.length > 0 ? (
              <button type="button" onClick={() => agregar(true)} className="h-9 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold">Confirmar diferencia y guardar</button>
            ) : (
              <button type="button" onClick={() => agregar(false)} className="h-9 px-3 rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-sm font-semibold">Guardar factura</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
