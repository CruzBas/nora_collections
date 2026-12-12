"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BarraSuperior from "@/app/components/barra-superior";
import { CuentaCartera, Perfil } from "@/app/components/types";
import { fetchCollectors, fetchCuentasCartera } from "@/lib/appdata";
import { PromesaListada, fetchPromesasPendientes } from "@/lib/gestion";
import {
  Acuerdo, ETIQUETA_SITUACION, SituacionAcuerdo, cuotaPendiente, fetchAcuerdos, nombreCuota,
  pendienteAcuerdo, proximaCuota, situacionAcuerdo,
} from "@/lib/acuerdos";
import { formatFecha, formatMonto, hoyCR } from "@/lib/formato";
import { rutaCuenta } from "@/lib/rutas";

const DIAS_PROXIMOS = 7;

function sumarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** «Vencida», «Hoy» o la fecha, con color. */
function Cuando({ fecha, hoy }: { fecha: string; hoy: string }) {
  if (fecha < hoy) return <span className="text-red-700 font-semibold">Vencida · {formatFecha(fecha)}</span>;
  if (fecha === hoy) return <span className="text-amber-700 font-semibold">Hoy</span>;
  return <span className="text-zinc-700">{formatFecha(fecha)}</span>;
}

function Seccion({ titulo, detalle, vacio, children, cantidad }: { titulo: string; detalle: string; vacio: string; cantidad: number; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-nora-line rounded-xl overflow-hidden">
      <div className="p-5 border-b border-nora-line">
        <h2 className="text-base font-semibold text-zinc-900">{titulo} <span className="text-zinc-400 font-medium">({cantidad})</span></h2>
        <p className="text-xs text-zinc-500 mt-1">{detalle}</p>
      </div>
      {cantidad === 0 ? <p className="p-5 text-sm text-zinc-500">{vacio}</p> : <div className="overflow-x-auto">{children}</div>}
    </section>
  );
}

const th = "py-3 px-4";
const td = "py-3 px-4 text-sm text-zinc-800";

// Agenda (Actividades): seguimientos, promesas y cuotas por fecha, y la lista
// de acuerdos con su situación (un acuerdo con cuota vencida sale «Incumplido»).
export default function AgendaVista() {
  const pathname = usePathname();
  const hoy = hoyCR();
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [promesas, setPromesas] = useState<PromesaListada[]>([]);
  const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([]);
  const [collectors, setCollectors] = useState<Perfil[]>([]);
  const [collector, setCollector] = useState("");
  const [situacion, setSituacion] = useState<SituacionAcuerdo | "">("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    // Empieza en «Todos»: por ahora cada collector ve y gestiona todas las cuentas.
    Promise.all([fetchCuentasCartera(), fetchPromesasPendientes(), fetchAcuerdos(), fetchCollectors()]).then(([c, p, a, cols]) => {
      setCuentas(c);
      setPromesas(p);
      setAcuerdos(a);
      setCollectors(cols);
      setCargando(false);
    });
  }, []);

  const deCollector = (id: string | null | undefined) => !collector || id === collector;
  const nombreCuenta = useMemo(() => new Map(cuentas.map((c) => [c.id, c])), [cuentas]);

  const seguimientos = cuentas
    .filter((c) => deCollector(c.collectorId) && c.proximoSeguimiento && c.proximoSeguimiento <= hoy)
    .sort((a, b) => (a.proximoSeguimiento ?? "").localeCompare(b.proximoSeguimiento ?? ""));

  const promesasVisibles = promesas.filter((p) => deCollector(p.collectorId) && p.fecha <= sumarDias(hoy, DIAS_PROXIMOS));

  const cuotas = acuerdos
    .filter((a) => a.estado === "vigente" && deCollector(a.collectorId))
    .flatMap((a) => a.plan.filter((c) => cuotaPendiente(c) > 0 && c.fecha <= sumarDias(hoy, DIAS_PROXIMOS)).map((c) => ({ acuerdo: a, cuota: c })))
    .sort((x, y) => x.cuota.fecha.localeCompare(y.cuota.fecha));

  const acuerdosVisibles = acuerdos.filter((a) => deCollector(a.collectorId) && (!situacion || situacionAcuerdo(a) === situacion));
  const incumplidos = acuerdos.filter((a) => deCollector(a.collectorId) && situacionAcuerdo(a) === "incumplido").length;

  const control = "h-10 rounded-lg border border-nora-line bg-white px-3 text-sm";
  const enlace = (cuentaId: string, texto: string) => (
    <Link href={rutaCuenta(pathname, cuentaId)} className="font-semibold text-nora-blue hover:underline">{texto}</Link>
  );

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Agenda" />
      <main className="p-4 md:p-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">Agenda</h1>
            <p className="text-sm text-zinc-600">Lo vencido y lo de hoy primero; promesas y cuotas de los próximos {DIAS_PROXIMOS} días.</p>
          </div>
          <label className="text-xs text-zinc-600 flex flex-col gap-1">
            Collector
            <select value={collector} onChange={(e) => setCollector(e.target.value)} className={control}>
              <option value="">Todos</option>
              {collectors.map((c) => <option key={c.id} value={c.id}>{c.nombre || c.email}</option>)}
            </select>
          </label>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando agenda...</p>
        ) : (
          <>
            {incumplidos > 0 && (
              <p role="status" className="text-sm p-3 rounded-lg border bg-red-50 text-red-800 border-red-200">
                {incumplidos} acuerdo(s) incumplido(s): tienen una cuota vencida sin pagar.{" "}
                <button type="button" onClick={() => setSituacion("incumplido")} className="font-semibold underline">Ver</button>
              </p>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
              <Seccion titulo="Seguimientos" detalle="Cuentas con seguimiento vencido o para hoy." vacio="No hay seguimientos pendientes." cantidad={seguimientos.length}>
                <table className="w-full text-left min-w-[420px]">
                  <thead><tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line"><th className={th}>Deudor</th><th className={th}>Seguimiento</th><th className={th}>Estado</th><th className={`${th} text-right`}>Saldo</th></tr></thead>
                  <tbody className="divide-y divide-zinc-100">
                    {seguimientos.map((c) => (
                      <tr key={c.id}>
                        <td className={td}>{enlace(c.id, c.cliente)}</td>
                        <td className={`${td} whitespace-nowrap`}><Cuando fecha={c.proximoSeguimiento!} hoy={hoy} /></td>
                        <td className={td}>{c.estadoNombre}</td>
                        <td className={`${td} text-right whitespace-nowrap`}>{formatMonto(c.saldoVencido, c.moneda)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Seccion>

              <Seccion titulo="Promesas de pago" detalle="Pendientes: vencidas, de hoy y próximas." vacio="No hay promesas pendientes." cantidad={promesasVisibles.length}>
                <table className="w-full text-left min-w-[380px]">
                  <thead><tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line"><th className={th}>Deudor</th><th className={th}>Fecha</th><th className={`${th} text-right`}>Monto</th></tr></thead>
                  <tbody className="divide-y divide-zinc-100">
                    {promesasVisibles.map((p) => (
                      <tr key={p.id}>
                        <td className={td}>{enlace(p.cuentaId, p.deudor)}</td>
                        <td className={`${td} whitespace-nowrap`}><Cuando fecha={p.fecha} hoy={hoy} /></td>
                        <td className={`${td} text-right whitespace-nowrap`}>{formatMonto(p.monto, p.moneda)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Seccion>
            </div>

            <Seccion titulo="Cuotas de acuerdos" detalle="Cuotas sin pagar: vencidas, de hoy y próximas." vacio="No hay cuotas pendientes en estos días." cantidad={cuotas.length}>
              <table className="w-full text-left min-w-[520px]">
                <thead><tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line"><th className={th}>Deudor</th><th className={th}>Cuota</th><th className={th}>Fecha</th><th className={`${th} text-right`}>Falta</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {cuotas.map(({ acuerdo, cuota }) => (
                    <tr key={cuota.id}>
                      <td className={td}>{enlace(acuerdo.cuentaId, acuerdo.deudor ?? nombreCuenta.get(acuerdo.cuentaId)?.cliente ?? "Cuenta")}</td>
                      <td className={td}>{nombreCuota(cuota)} de {acuerdo.cuotas}</td>
                      <td className={`${td} whitespace-nowrap`}><Cuando fecha={cuota.fecha} hoy={hoy} /></td>
                      <td className={`${td} text-right whitespace-nowrap font-semibold`}>{formatMonto(cuotaPendiente(cuota), acuerdo.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Seccion>

            <section className="bg-white border border-nora-line rounded-xl overflow-hidden">
              <div className="p-5 border-b border-nora-line flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900">Acuerdos de pago <span className="text-zinc-400 font-medium">({acuerdosVisibles.length})</span></h2>
                  <p className="text-xs text-zinc-500 mt-1">Se crean desde el perfil del deudor.</p>
                </div>
                <select value={situacion} onChange={(e) => setSituacion(e.target.value as SituacionAcuerdo | "")} aria-label="Situación del acuerdo" className={control}>
                  <option value="">Todas las situaciones</option>
                  {(Object.keys(ETIQUETA_SITUACION) as SituacionAcuerdo[]).map((s) => <option key={s} value={s}>{ETIQUETA_SITUACION[s].texto}</option>)}
                </select>
              </div>
              {acuerdosVisibles.length === 0 ? (
                <p className="p-5 text-sm text-zinc-500">No hay acuerdos con este filtro.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[640px]">
                    <thead><tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line"><th className={th}>Deudor</th><th className={th}>Situación</th><th className={`${th} text-right`}>Total</th><th className={`${th} text-right`}>Falta</th><th className={th}>Próxima cuota</th></tr></thead>
                    <tbody className="divide-y divide-zinc-100">
                      {acuerdosVisibles.map((a) => {
                        const s = situacionAcuerdo(a);
                        const proxima = a.estado === "vigente" ? proximaCuota(a) : null;
                        return (
                          <tr key={a.id}>
                            <td className={td}>{enlace(a.cuentaId, a.deudor ?? "Cuenta")}</td>
                            <td className={td}><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ETIQUETA_SITUACION[s].clase}`}>{ETIQUETA_SITUACION[s].texto}</span></td>
                            <td className={`${td} text-right whitespace-nowrap`}>{formatMonto(a.totalLiquidar + a.montoInteres, a.moneda)}</td>
                            <td className={`${td} text-right whitespace-nowrap`}>{a.estado === "vigente" ? formatMonto(pendienteAcuerdo(a), a.moneda) : "—"}</td>
                            <td className={`${td} whitespace-nowrap`}>
                              {proxima ? <>{nombreCuota(proxima)} · <Cuando fecha={proxima.fecha} hoy={hoy} /></> : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
