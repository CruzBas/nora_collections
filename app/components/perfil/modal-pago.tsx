"use client";

import { useState } from "react";
import { CuentaCartera } from "@/app/components/types";
import { subirFactura } from "@/lib/appdata";
import { Factura, METODOS_PAGO, registrarPago, textoMora } from "@/lib/pagos";
import { formatFecha, formatMonto, hoyCR } from "@/lib/formato";
import { Acuerdo, cuotaPendiente, nombreCuota, pendienteAcuerdo, proximaCuota } from "@/lib/acuerdos";

interface Props {
  cuenta: CuentaCartera;
  facturas: Factura[];
  acuerdo: Acuerdo | null;
  onCerrar: () => void;
  onRegistrado: () => void;
}

const campo = "w-full h-11 px-3 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none";
const etiqueta = "text-xs font-medium text-zinc-600 flex flex-col gap-1.5";

// Registra un pago con comprobante. El servidor lo aplica a las facturas
// (la elegida primero, luego la más antigua), baja el saldo y calcula la comisión.
// Con acuerdo vigente, el pago se aplica a las cuotas en orden: el tope es lo
// que falta del acuerdo (incluye interés) y solo el capital baja facturas.
export default function ModalPago({ cuenta, facturas, acuerdo, onCerrar, onRegistrado }: Props) {
  const abiertas = facturas.filter((f) => f.saldo > 0);
  const moneda = cuenta.moneda ?? "CRC";
  const proxima = acuerdo ? proximaCuota(acuerdo) : null;
  const maximo = acuerdo ? pendienteAcuerdo(acuerdo) : cuenta.saldoVencido;
  const [monto, setMonto] = useState(proxima ? String(cuotaPendiente(proxima)) : "");
  const [fecha, setFecha] = useState(hoyCR());
  const [metodo, setMetodo] = useState<string>("sinpe");
  const [referencia, setReferencia] = useState("");
  const [factura, setFactura] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = Number(monto);
    if (!(valor > 0)) return setError("Escribe un monto mayor que cero.");
    if (valor > maximo) {
      return setError(acuerdo
        ? `El pago supera lo que falta del acuerdo (${formatMonto(maximo, moneda)}).`
        : `El pago supera el saldo (${formatMonto(maximo, moneda)}).`);
    }
    setGuardando(true);
    setError(null);
    try {
      const comprobante = archivo ? await subirFactura(archivo, cuenta.cliente) : null;
      const { error } = await registrarPago({
        cuentaId: cuenta.id,
        monto: valor,
        fecha,
        moneda,
        metodo,
        referencia,
        comprobante,
        facturas: factura ? [factura] : undefined,
      });
      if (error) throw error;
      onRegistrado();
    } catch (err) {
      setError(`No se registró el pago: ${err instanceof Error ? err.message : "error desconocido"}`);
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-pago">
      <div className="absolute inset-0 bg-zinc-950/50" onClick={onCerrar} />
      <form onSubmit={guardar} className="relative bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="titulo-pago" className="text-lg font-semibold text-zinc-900">Registrar pago</h2>
            <p className="text-sm text-zinc-600">{cuenta.cliente} · Debe {formatMonto(cuenta.saldoVencido, moneda)}</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="p-1 rounded-lg hover:bg-zinc-100">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {acuerdo && (
          <p className="text-xs p-3 rounded-lg border bg-blue-50 text-zinc-800 border-blue-200">
            Acuerdo vigente: falta {formatMonto(maximo, moneda)}.
            {proxima && <> Próxima: {nombreCuota(proxima)} de {formatMonto(cuotaPendiente(proxima), moneda)} el {formatFecha(proxima.fecha)}.</>}
            {" "}Se aplica a las cuotas en orden.
          </p>
        )}

        {error && <p role="alert" className="text-xs font-medium p-3 rounded-lg border bg-red-50 text-red-700 border-red-200">{error}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={etiqueta}>
            Monto ({moneda})
            <input type="number" inputMode="decimal" min="0.01" step="0.01" max={maximo} required value={monto} onChange={(e) => setMonto(e.target.value)} className={campo} autoFocus />
          </label>
          <label className={etiqueta}>
            Fecha del pago
            <input type="date" required max={hoyCR()} value={fecha} onChange={(e) => setFecha(e.target.value)} className={campo} />
          </label>
          <label className={etiqueta}>
            Método
            <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className={campo}>
              {METODOS_PAGO.map((m) => <option key={m.clave} value={m.clave}>{m.nombre}</option>)}
            </select>
          </label>
          <label className={etiqueta}>
            Referencia
            <input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Número de comprobante" className={campo} />
          </label>
          <label className={`${etiqueta} sm:col-span-2`}>
            Aplicar a
            <select value={factura} onChange={(e) => setFactura(e.target.value)} className={campo}>
              <option value="">Automático: la factura más antigua primero</option>
              {abiertas.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.esSaldoInicial ? "Saldo inicial" : `Factura ${f.numero}`} · {formatMonto(f.saldo, moneda)} · mora {textoMora(f.vencimiento)}
                </option>
              ))}
            </select>
          </label>
          <label className={`${etiqueta} sm:col-span-2`}>
            Comprobante (PDF o imagen)
            <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="text-sm" />
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCerrar} className="h-11 px-4 rounded-lg border border-nora-line text-sm font-semibold">Cancelar</button>
          <button type="submit" disabled={guardando} className="h-11 px-5 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/50 text-white text-sm font-semibold">
            {guardando ? "Registrando..." : "Registrar pago"}
          </button>
        </div>
      </form>
    </div>
  );
}
