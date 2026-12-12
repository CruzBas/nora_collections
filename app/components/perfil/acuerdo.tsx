"use client";

import { useMemo, useState } from "react";
import { CuentaCartera } from "@/app/components/types";
import {
  Acuerdo, ETIQUETA_SITUACION, FRECUENCIAS, Frecuencia, cancelarAcuerdo, crearAcuerdo, cuotaPendiente,
  cuotaVencida, nombreCuota, pendienteAcuerdo, planPropuesto, situacionAcuerdo,
} from "@/lib/acuerdos";
import { formatFecha, formatMonto, hoyCR } from "@/lib/formato";

interface Props {
  cuenta: CuentaCartera;
  acuerdos: Acuerdo[];
  bloqueado: boolean;
  onCambio: () => void;
}

const campo = "w-full h-10 px-3 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none";
const etiqueta = "text-xs font-medium text-zinc-600 flex flex-col gap-1";

function TablaCuotas({ acuerdo }: { acuerdo: Acuerdo }) {
  const hoy = hoyCR();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left min-w-[420px]">
        <thead>
          <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
            <th className="py-2 pr-3">Cuota</th>
            <th className="py-2 pr-3">Fecha</th>
            <th className="py-2 pr-3 text-right">Monto</th>
            <th className="py-2 pr-3 text-right">Pagado</th>
            <th className="py-2">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {acuerdo.plan.map((c) => {
            const vencida = acuerdo.estado === "vigente" && cuotaVencida(c, hoy);
            const pagada = cuotaPendiente(c) <= 0;
            return (
              <tr key={c.id}>
                <td className="py-2 pr-3 text-sm text-zinc-800">{nombreCuota(c)}</td>
                <td className="py-2 pr-3 text-sm text-zinc-800 whitespace-nowrap">{formatFecha(c.fecha)}</td>
                <td className="py-2 pr-3 text-sm text-zinc-800 text-right whitespace-nowrap">
                  {formatMonto(c.monto, acuerdo.moneda)}
                  {c.interes > 0 && <span className="block text-[11px] text-zinc-500">interés {formatMonto(c.interes, acuerdo.moneda)}</span>}
                </td>
                <td className="py-2 pr-3 text-sm text-zinc-800 text-right whitespace-nowrap">{formatMonto(c.pagado, acuerdo.moneda)}</td>
                <td className={`py-2 text-sm font-medium ${pagada ? "text-emerald-700" : vencida ? "text-red-700" : "text-zinc-600"}`}>
                  {pagada ? "Pagada" : vencida ? "Vencida" : c.pagado > 0 ? "Abonada" : "Pendiente"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Acuerdo de pago de la cuenta: el vigente con sus cuotas, el formulario para
// crear uno y los anteriores. Los pagos se registran con «Registrar pago».
export default function AcuerdoCuenta({ cuenta, acuerdos, bloqueado, onCambio }: Props) {
  const moneda = cuenta.moneda ?? "CRC";
  const vigente = acuerdos.find((a) => a.estado === "vigente") ?? null;
  const anteriores = acuerdos.filter((a) => a.estado !== "vigente");
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [form, setForm] = useState({
    total: String(cuenta.saldoVencido),
    prima: "0",
    fechaPrima: hoyCR(),
    cuotas: "3",
    frecuencia: "mensual" as Frecuencia,
    interesPct: "0",
    primeraCuota: hoyCR(),
  });

  const plan = useMemo(
    () =>
      planPropuesto({
        total: Number(form.total),
        prima: Number(form.prima) || 0,
        cuotas: Number(form.cuotas),
        frecuencia: form.frecuencia,
        interesPct: Number(form.interesPct) || 0,
        fechaPrima: form.fechaPrima,
        primeraCuota: form.primeraCuota,
      }),
    [form]
  );
  const descuento = Math.max(0, cuenta.saldoVencido - (Number(form.total) || 0));

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(form.total);
    const prima = Number(form.prima) || 0;
    const cuotas = Number(form.cuotas);
    if (!(total > 0) || total > cuenta.saldoVencido) return setError(`El total a liquidar debe ser mayor que cero y no mayor que el saldo (${formatMonto(cuenta.saldoVencido, moneda)}).`);
    if (prima < 0 || prima >= total) return setError("La prima debe ser menor que el total a liquidar.");
    if (!Number.isInteger(cuotas) || cuotas < 1 || cuotas > 120) return setError("El número de cuotas debe ser un entero entre 1 y 120.");
    setGuardando(true);
    setError(null);
    const { error } = await crearAcuerdo({
      cuentaId: cuenta.id,
      total,
      prima,
      cuotas,
      frecuencia: form.frecuencia,
      interesPct: Number(form.interesPct) || 0,
      fechaPrima: form.fechaPrima,
      primeraCuota: form.primeraCuota,
    });
    setGuardando(false);
    if (error) return setError(`No se creó el acuerdo: ${error.message}`);
    setCreando(false);
    onCambio();
  };

  const cancelar = async (a: Acuerdo) => {
    const motivo = window.prompt("Motivo para cancelar el acuerdo:");
    if (motivo === null) return;
    const { error } = await cancelarAcuerdo(a.id, motivo);
    if (error) setError(`No se canceló: ${error.message}`);
    onCambio();
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900">Acuerdo de pago</h2>
        {!vigente && !creando && !bloqueado && cuenta.saldoVencido > 0 && (
          <button type="button" onClick={() => setCreando(true)} className="text-sm font-semibold text-nora-blue hover:underline">
            Crear acuerdo
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-xs font-medium p-3 rounded-lg border bg-red-50 text-red-700 border-red-200">{error}</p>}

      {vigente ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-700">
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ETIQUETA_SITUACION[situacionAcuerdo(vigente)].clase}`}>
              {ETIQUETA_SITUACION[situacionAcuerdo(vigente)].texto}
            </span>
            <span>Total a liquidar {formatMonto(vigente.totalLiquidar, vigente.moneda)}</span>
            {vigente.montoInteres > 0 && <span>Interés {vigente.interesPct}% ({formatMonto(vigente.montoInteres, vigente.moneda)})</span>}
            <span className="font-semibold text-zinc-900">Falta {formatMonto(pendienteAcuerdo(vigente), vigente.moneda)}</span>
          </div>
          {vigente.descuentoPactado > 0 && (
            <p className="text-xs text-zinc-600">
              Al cumplirse se descuentan {formatMonto(vigente.descuentoPactado, vigente.moneda)} del saldo (saldo al acordar: {formatMonto(vigente.saldoAlCrear, vigente.moneda)}).
            </p>
          )}
          <TablaCuotas acuerdo={vigente} />
          {!bloqueado && (
            <button type="button" onClick={() => cancelar(vigente)} className="self-end text-xs font-semibold text-red-700 hover:underline">
              Cancelar acuerdo
            </button>
          )}
        </div>
      ) : !creando ? (
        <p className="text-sm text-zinc-500">Sin acuerdo vigente.</p>
      ) : null}

      {creando && (
        <form onSubmit={crear} className="border-t border-nora-line pt-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className={etiqueta}>
              Total a liquidar ({moneda})
              <input type="number" min="0.01" step="0.01" max={cuenta.saldoVencido} required value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} className={campo} />
            </label>
            <label className={etiqueta}>
              Interés (% sobre lo financiado)
              <input type="number" min="0" max="100" step="0.01" value={form.interesPct} onChange={(e) => setForm({ ...form, interesPct: e.target.value })} className={campo} />
            </label>
            <label className={etiqueta}>
              Prima ({moneda})
              <input type="number" min="0" step="0.01" value={form.prima} onChange={(e) => setForm({ ...form, prima: e.target.value })} className={campo} />
            </label>
            <label className={etiqueta}>
              Fecha de la prima
              <input type="date" disabled={!(Number(form.prima) > 0)} value={form.fechaPrima} onChange={(e) => setForm({ ...form, fechaPrima: e.target.value })} className={`${campo} disabled:bg-zinc-100`} />
            </label>
            <label className={etiqueta}>
              Número de cuotas
              <input type="number" min="1" max="120" step="1" required value={form.cuotas} onChange={(e) => setForm({ ...form, cuotas: e.target.value })} className={campo} />
            </label>
            <label className={etiqueta}>
              Frecuencia
              <select value={form.frecuencia} onChange={(e) => setForm({ ...form, frecuencia: e.target.value as Frecuencia })} className={campo}>
                {FRECUENCIAS.map((f) => <option key={f.valor} value={f.valor}>{f.etiqueta}</option>)}
              </select>
            </label>
            <label className={`${etiqueta} sm:col-span-2`}>
              Fecha de la primera cuota
              <input type="date" required value={form.primeraCuota} onChange={(e) => setForm({ ...form, primeraCuota: e.target.value })} className={campo} />
            </label>
          </div>

          {plan && (
            <div className="text-xs text-zinc-700 bg-nora-bg border border-nora-line rounded-lg p-3 flex flex-col gap-1">
              <p>
                Financia {formatMonto(plan.financiar, moneda)}
                {plan.interes > 0 && <> + interés {formatMonto(plan.interes, moneda)}</>}
                {descuento > 0 && <> · descuento al cumplir {formatMonto(descuento, moneda)}</>}
              </p>
              <p>
                {plan.cuotas.map((c) => `${nombreCuota(c)}: ${formatMonto(c.monto, moneda)} el ${formatFecha(c.fecha)}`).join(" · ")}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setCreando(false); setError(null); }} className="h-10 px-4 rounded-lg border border-nora-line text-sm font-semibold">Cancelar</button>
            <button type="submit" disabled={guardando || !plan} className="h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/50 text-white text-sm font-semibold">
              {guardando ? "Creando..." : "Crear acuerdo"}
            </button>
          </div>
        </form>
      )}

      {anteriores.length > 0 && (
        <details className="border-t border-nora-line pt-3">
          <summary className="text-sm font-medium text-zinc-700 cursor-pointer">Acuerdos anteriores ({anteriores.length})</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {anteriores.map((a) => (
              <li key={a.id} className="text-sm text-zinc-700">
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold mr-2 ${ETIQUETA_SITUACION[a.estado].clase}`}>{ETIQUETA_SITUACION[a.estado].texto}</span>
                {formatMonto(a.totalLiquidar, a.moneda)} en {a.cuotas} cuota(s) · {formatFecha(a.createdAt.slice(0, 10))}
                {a.cerradoEn && <> → {formatFecha(a.cerradoEn.slice(0, 10))}</>}
                {a.motivoCierre && <span className="block text-xs text-zinc-500">Motivo: {a.motivoCierre}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
