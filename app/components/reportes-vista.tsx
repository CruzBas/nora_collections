"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import { Perfil } from "@/app/components/types";
import { fetchTodosLosPerfiles } from "@/lib/appdata";
import { ComisionPago, PagoListado, fetchComisiones, fetchPagos } from "@/lib/pagos";
import { formatMonto, hoyCR } from "@/lib/formato";
import { descargarCSV } from "@/lib/csv";

type Agrupar = "mes" | "collector" | "cliente";

const AGRUPACIONES: { valor: Agrupar; etiqueta: string }[] = [
  { valor: "mes", etiqueta: "Mes" },
  { valor: "collector", etiqueta: "Collector" },
  { valor: "cliente", etiqueta: "Cliente" },
];

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (yyyymm: string) => `${MESES[Number(yyyymm.slice(5, 7)) - 1]} ${yyyymm.slice(0, 4)}`;

interface Fila {
  clave: string;
  grupo: string;
  moneda: string;
  pagos: number;
  recuperado: number;
  interes: number;
  comision: number;
  porDefinir: number;
}

// Recuperación por mes, por collector (quien registró el pago) o por cliente,
// siempre separada por moneda. Recuperado = lo cobrado (incluye interés de
// acuerdos); los descuentos de acuerdos no cuentan. La comisión solo se pide
// si quien mira es admin (el servidor tampoco se la entrega a un collector).
export default function ReportesVista({ esAdmin }: { esAdmin: boolean }) {
  const anio = hoyCR().slice(0, 4);
  const [desde, setDesde] = useState(`${anio}-01-01`);
  const [hasta, setHasta] = useState(hoyCR());
  const [agrupar, setAgrupar] = useState<Agrupar>("mes");
  const [pagos, setPagos] = useState<PagoListado[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [comisiones, setComisiones] = useState<Map<string, ComisionPago>>(new Map());
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(
    () =>
      Promise.all([fetchPagos(desde, hasta), fetchTodosLosPerfiles()]).then(async ([p, pf]) => {
        const validos = p.filter((x) => !x.anulado);
        setPagos(validos);
        setPerfiles(pf);
        setComisiones(esAdmin ? await fetchComisiones(validos.map((x) => x.id)) : new Map());
        setCargando(false);
      }),
    [desde, hasta, esAdmin]
  );

  useEffect(() => {
    cargar();
  }, [cargar]);

  const filas = useMemo(() => {
    const nombre = (id: string | null) => {
      const p = perfiles.find((x) => x.id === id);
      return p ? p.nombre || p.email : "Sin registrar";
    };
    const grupoDe = (p: PagoListado): [string, string] =>
      agrupar === "mes"
        ? [p.fecha.slice(0, 7), nombreMes(p.fecha.slice(0, 7))]
        : agrupar === "collector"
          ? [p.userId ?? "", nombre(p.userId)]
          : [p.clienteId, p.clienteNombre || "Sin cliente"];
    const mapa = new Map<string, Fila>();
    pagos.forEach((p) => {
      const [clave, grupo] = grupoDe(p);
      const k = `${clave}|${p.moneda}`;
      const f = mapa.get(k) ?? { clave, grupo, moneda: p.moneda, pagos: 0, recuperado: 0, interes: 0, comision: 0, porDefinir: 0 };
      const c = comisiones.get(p.id);
      f.pagos += 1;
      f.recuperado += p.monto;
      f.interes += p.montoInteres;
      f.comision += c?.monto ?? 0;
      f.porDefinir += c?.porDefinir ? 1 : 0;
      mapa.set(k, f);
    });
    return Array.from(mapa.values()).sort((a, b) =>
      agrupar === "mes" ? b.clave.localeCompare(a.clave) || a.moneda.localeCompare(b.moneda) : b.recuperado - a.recuperado
    );
  }, [pagos, perfiles, comisiones, agrupar]);

  const totales = useMemo(() => {
    const t = new Map<string, Fila>();
    filas.forEach((f) => {
      const x = t.get(f.moneda) ?? { clave: f.moneda, grupo: "Total", moneda: f.moneda, pagos: 0, recuperado: 0, interes: 0, comision: 0, porDefinir: 0 };
      x.pagos += f.pagos;
      x.recuperado += f.recuperado;
      x.interes += f.interes;
      x.comision += f.comision;
      x.porDefinir += f.porDefinir;
      t.set(f.moneda, x);
    });
    return Array.from(t.values());
  }, [filas]);

  const etiquetaGrupo = AGRUPACIONES.find((a) => a.valor === agrupar)!.etiqueta;

  const exportar = () =>
    descargarCSV(
      `recuperacion_por_${agrupar}_${desde}_${hasta}.csv`,
      [etiquetaGrupo, "Moneda", "Pagos", "Recuperado", "Interés", "Capital", ...(esAdmin ? ["Comisión", "Pagos con comisión por definir"] : [])],
      filas.map((f) => [
        f.grupo, f.moneda, f.pagos, f.recuperado.toFixed(2), f.interes.toFixed(2), (f.recuperado - f.interes).toFixed(2),
        ...(esAdmin ? [f.comision.toFixed(2), f.porDefinir] : []),
      ])
    );

  const control = "h-10 rounded-lg border border-nora-line bg-white px-3 text-sm";
  const th = "py-3 px-4";
  const celdas = (f: Fila, negrita = false) => (
    <>
      <td className={`py-3 px-4 text-sm text-zinc-800 ${negrita ? "font-semibold" : ""}`}>{f.grupo}</td>
      <td className="py-3 px-4 text-sm text-zinc-700">{f.moneda}</td>
      <td className="py-3 px-4 text-sm text-zinc-700 text-right">{f.pagos}</td>
      <td className="py-3 px-4 text-sm font-semibold text-zinc-900 text-right whitespace-nowrap">{formatMonto(f.recuperado, f.moneda)}</td>
      <td className="py-3 px-4 text-sm text-zinc-700 text-right whitespace-nowrap">{formatMonto(f.interes, f.moneda)}</td>
      <td className="py-3 px-4 text-sm text-zinc-700 text-right whitespace-nowrap">{formatMonto(f.recuperado - f.interes, f.moneda)}</td>
      {esAdmin && (
        <td className="py-3 px-4 text-sm text-right whitespace-nowrap">
          {formatMonto(f.comision, f.moneda)}
          {f.porDefinir > 0 && <span className="block text-[11px] text-amber-700">{f.porDefinir} por definir</span>}
        </td>
      )}
    </>
  );

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Reportes" />
      <main className="p-4 md:p-8 flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Reportes de recuperación</h1>
          <p className="text-sm text-zinc-600">
            Pagos válidos del período, separados por moneda. Recuperado incluye el interés de acuerdos; capital es lo que bajó facturas.
            Por collector se cuenta a quien registró el pago.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-zinc-600 flex flex-col gap-1">Desde<input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className={control} /></label>
          <label className="text-xs text-zinc-600 flex flex-col gap-1">Hasta<input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className={control} /></label>
          <div className="flex rounded-lg border border-nora-line bg-white overflow-hidden" role="group" aria-label="Agrupar por">
            {AGRUPACIONES.map((a) => (
              <button
                key={a.valor}
                type="button"
                aria-pressed={agrupar === a.valor}
                onClick={() => setAgrupar(a.valor)}
                className={`h-10 px-4 text-sm font-medium ${agrupar === a.valor ? "bg-nora-blue text-white" : "text-zinc-700 hover:bg-zinc-50"}`}
              >
                Por {a.etiqueta.toLowerCase()}
              </button>
            ))}
          </div>
          <button type="button" onClick={exportar} disabled={filas.length === 0} className={`${control} font-medium hover:border-nora-blue disabled:opacity-50 ml-auto`}>
            Descargar CSV
          </button>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando reporte...</p>
        ) : (
          <div className="bg-white border border-nora-line rounded-xl overflow-x-auto">
            <table className="w-full text-left min-w-[680px]">
              <thead>
                <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                  <th className={th}>{etiquetaGrupo}</th>
                  <th className={th}>Moneda</th>
                  <th className={`${th} text-right`}>Pagos</th>
                  <th className={`${th} text-right`}>Recuperado</th>
                  <th className={`${th} text-right`}>Interés</th>
                  <th className={`${th} text-right`}>Capital</th>
                  {esAdmin && <th className={`${th} text-right`}>Comisión</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filas.length === 0 ? (
                  <tr><td colSpan={esAdmin ? 7 : 6} className="py-8 text-center text-sm text-zinc-500">No hay pagos en este período.</td></tr>
                ) : (
                  filas.map((f) => <tr key={`${f.clave}|${f.moneda}`}>{celdas(f)}</tr>)
                )}
              </tbody>
              {totales.length > 0 && (
                <tfoot className="border-t-2 border-nora-line bg-nora-bg">
                  {totales.map((t) => <tr key={t.moneda}>{celdas(t, true)}</tr>)}
                </tfoot>
              )}
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
