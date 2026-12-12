"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BarraSuperior from "@/app/components/barra-superior";
import { Perfil } from "@/app/components/types";
import { abrirArchivo, fetchTodosLosPerfiles } from "@/lib/appdata";
import { ComisionPago, PagoListado, anularPago, fetchComisiones, fetchPagos, nombreMetodo } from "@/lib/pagos";
import { formatFecha, formatMonto, hoyCR } from "@/lib/formato";
import { rutaCuenta } from "@/lib/rutas";

type Aviso = { tipo: "ok" | "error"; texto: string };

function sumarPorMoneda(filas: { moneda: string; monto: number }[]): string {
  const t = new Map<string, number>();
  filas.forEach((f) => t.set(f.moneda, (t.get(f.moneda) ?? 0) + f.monto));
  return t.size ? Array.from(t, ([m, v]) => formatMonto(v, m)).join(" + ") : formatMonto(0);
}

const primerDiaDelMes = () => `${hoyCR().slice(0, 7)}-01`;

// Pagos registrados por período. La comisión solo se pide cuando quien mira es
// admin (el servidor tampoco se la entrega a un collector).
export default function PagosVista({ esAdmin }: { esAdmin: boolean }) {
  const pathname = usePathname();
  const [desde, setDesde] = useState(primerDiaDelMes());
  const [hasta, setHasta] = useState(hoyCR());
  const [collector, setCollector] = useState("");
  const [pagos, setPagos] = useState<PagoListado[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [comisiones, setComisiones] = useState<Map<string, ComisionPago>>(new Map());
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const cargar = useCallback(
    () =>
      Promise.all([fetchPagos(desde, hasta), fetchTodosLosPerfiles()]).then(async ([p, pf]) => {
        setPagos(p);
        setPerfiles(pf);
        setComisiones(esAdmin ? await fetchComisiones(p.map((x) => x.id)) : new Map());
        setCargando(false);
      }),
    [desde, hasta, esAdmin]
  );

  useEffect(() => {
    cargar();
  }, [cargar]);

  const nombre = useCallback((id: string | null) => {
    const p = perfiles.find((x) => x.id === id);
    return p ? p.nombre || p.email : "—";
  }, [perfiles]);

  const visibles = useMemo(() => pagos.filter((p) => !collector || p.userId === collector), [pagos, collector]);
  const validos = visibles.filter((p) => !p.anulado);
  const comisionTotal = sumarPorMoneda(
    validos.map((p) => ({ moneda: p.moneda, monto: comisiones.get(p.id)?.monto ?? 0 }))
  );
  const porDefinir = validos.filter((p) => comisiones.get(p.id)?.porDefinir).length;

  const anular = async (p: PagoListado) => {
    const motivo = window.prompt(`Motivo para anular el pago de ${formatMonto(p.monto, p.moneda)} de ${p.deudor}:`);
    if (motivo === null) return;
    const { error } = await anularPago(p.id, motivo);
    setAviso(error ? { tipo: "error", texto: `No se anuló: ${error.message}` } : { tipo: "ok", texto: "Pago anulado. El saldo volvió a la cuenta." });
    cargar();
  };

  const exportarCSV = () => {
    const celda = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const encabezados = ["Fecha", "Deudor", "Cliente", "Moneda", "Monto", "Método", "Referencia", "Registró", "Anulado",
      ...(esAdmin ? ["Comisión", "Comisión por definir"] : [])];
    const filas = visibles.map((p) => [
      p.fecha, p.deudor, p.clienteNombre, p.moneda, p.monto, nombreMetodo(p.metodo), p.referencia, nombre(p.userId), p.anulado ? "Sí" : "No",
      ...(esAdmin ? [comisiones.get(p.id)?.monto ?? 0, comisiones.get(p.id)?.porDefinir ? "Sí" : "No"] : []),
    ].map(celda).join(","));
    const blob = new Blob(["\uFEFF" + [encabezados.join(","), ...filas].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pagos_${desde}_${hasta}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const control = "h-10 rounded-lg border border-nora-line bg-white px-3 text-sm";

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Pagos" />
      <main className="p-4 md:p-8 flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Pagos</h1>
          <p className="text-sm text-zinc-600">Los pagos se registran desde el perfil de cada deudor.</p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-zinc-600 flex flex-col gap-1">Desde<input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className={control} /></label>
          <label className="text-xs text-zinc-600 flex flex-col gap-1">Hasta<input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className={control} /></label>
          <label className="text-xs text-zinc-600 flex flex-col gap-1">
            Registró
            <select value={collector} onChange={(e) => setCollector(e.target.value)} className={control}>
              <option value="">Todos</option>
              {perfiles.filter((p) => p.rol !== "cliente").map((p) => <option key={p.id} value={p.id}>{p.nombre || p.email}</option>)}
            </select>
          </label>
          <button type="button" onClick={exportarCSV} className={`${control} font-medium hover:border-nora-blue ml-auto`}>Descargar CSV</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <section className="bg-nora-surface text-white rounded-xl p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-nora-sky">Recuperado</h2>
            <p className="text-2xl font-semibold mt-1">{sumarPorMoneda(validos)}</p>
            <p className="text-xs text-zinc-300 mt-1">{validos.length} pago(s) válidos</p>
          </section>
          {esAdmin && (
            <section className="bg-white border border-nora-line rounded-xl p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Comisión</h2>
              <p className="text-2xl font-semibold text-zinc-900 mt-1">{comisionTotal}</p>
              <p className={`text-xs mt-1 ${porDefinir ? "text-amber-700" : "text-zinc-500"}`}>
                {porDefinir ? `${porDefinir} pago(s) con comisión por definir (falta vencimiento o tasa)` : "Todo calculado"}
              </p>
            </section>
          )}
        </div>

        {aviso && (
          <p role={aviso.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
            {aviso.texto}
          </p>
        )}

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando pagos...</p>
        ) : (
          <div className="bg-white border border-nora-line rounded-xl overflow-x-auto">
            <table className="w-full text-left min-w-[760px]">
              <thead>
                <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Deudor</th>
                  <th className="py-3 px-4 text-right">Monto</th>
                  <th className="py-3 px-4">Método</th>
                  <th className="py-3 px-4">Registró</th>
                  {esAdmin && <th className="py-3 px-4 text-right">Comisión</th>}
                  <th className="py-3 px-4"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibles.length === 0 ? (
                  <tr><td colSpan={7} className="py-8 text-center text-sm text-zinc-500">No hay pagos en este período.</td></tr>
                ) : (
                  visibles.map((p) => {
                    const c = comisiones.get(p.id);
                    return (
                      <tr key={p.id} className={p.anulado ? "opacity-60" : ""}>
                        <td className="py-3 px-4 text-sm text-zinc-800 whitespace-nowrap">{formatFecha(p.fecha)}</td>
                        <td className="py-3 px-4">
                          <Link href={rutaCuenta(pathname, p.cuentaId)} className="text-sm font-semibold text-nora-blue hover:underline">{p.deudor}</Link>
                          {p.anulado && <p className="text-xs text-red-700">Anulado: {p.motivoAnulacion}</p>}
                        </td>
                        <td className={`py-3 px-4 text-sm font-semibold text-right whitespace-nowrap ${p.anulado ? "line-through" : "text-zinc-900"}`}>{formatMonto(p.monto, p.moneda)}</td>
                        <td className="py-3 px-4 text-sm text-zinc-700">{nombreMetodo(p.metodo)}{p.referencia ? ` · ${p.referencia}` : ""}</td>
                        <td className="py-3 px-4 text-sm text-zinc-700">{nombre(p.userId)}</td>
                        {esAdmin && (
                          <td className="py-3 px-4 text-sm text-right whitespace-nowrap">
                            {p.anulado ? "—" : c ? (
                              <>
                                {formatMonto(c.monto, p.moneda)}
                                {c.porDefinir && <span className="block text-[11px] text-amber-700">Por definir</span>}
                              </>
                            ) : "—"}
                          </td>
                        )}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {p.comprobante && (
                            <button type="button" onClick={() => abrirArchivo("facturas", p.comprobante!)} className="text-xs font-semibold text-nora-blue hover:underline mr-3">Comprobante</button>
                          )}
                          {esAdmin && !p.anulado && (
                            <button type="button" onClick={() => anular(p)} className="text-xs font-semibold text-red-700 hover:underline">Anular</button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
