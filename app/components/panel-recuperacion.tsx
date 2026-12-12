"use client";

import { useEffect, useState } from "react";
import { fetchConfiguracion } from "@/lib/appdata";
import { PagoListado, fetchPagos, fetchTotalesComision } from "@/lib/pagos";
import { formatMonto, formatPorMoneda, hoyCR } from "@/lib/formato";

export type MetaMensual = Record<string, number>;
export const META_POR_DEFECTO: MetaMensual = { CRC: 0, USD: 0 };

interface Props {
  esAdmin: boolean;
  /** Collector que mira: su recuperado y su aporte a la meta del equipo. */
  userId?: string;
}

const sumar = (pagos: PagoListado[], moneda: string) => pagos.filter((p) => p.moneda === moneda).reduce((t, p) => t + p.monto, 0);

function Barra({ valor, meta }: { valor: number; meta: number }) {
  const pct = meta > 0 ? Math.min(100, Math.round((valor / meta) * 100)) : 0;
  return (
    <div className="w-full bg-white/15 h-1.5 rounded-full overflow-hidden mt-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="bg-nora-sky h-full" style={{ width: `${pct}%` }} />
    </div>
  );
}

// Recuperado del mes (pagos válidos) frente a la meta mensual por moneda.
// Al admin le agrega la comisión del mes y la acumulada.
export default function PanelRecuperacion({ esAdmin, userId }: Props) {
  const [pagos, setPagos] = useState<PagoListado[]>([]);
  const [meta, setMeta] = useState<MetaMensual>(META_POR_DEFECTO);
  const [comision, setComision] = useState<{ mes: { moneda: string; monto: number }[]; acumulada: { moneda: string; monto: number }[] } | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchPagos(`${hoyCR().slice(0, 7)}-01`, hoyCR()),
      fetchConfiguracion<MetaMensual>("meta_mensual", META_POR_DEFECTO),
      esAdmin ? fetchTotalesComision() : Promise.resolve(null),
    ]).then(([p, m, c]) => {
      setPagos(p.filter((x) => !x.anulado));
      setMeta({ ...META_POR_DEFECTO, ...m });
      setComision(c);
      setCargando(false);
    });
  }, [esAdmin]);

  if (cargando) return <p className="text-sm text-zinc-400">Cargando recuperación...</p>;

  const mios = userId ? pagos.filter((p) => p.userId === userId) : pagos;
  // Colones siempre; dólares solo si hay pagos o meta en dólares.
  const monedas = ["CRC", "USD"].filter((m) => m === "CRC" || sumar(pagos, m) > 0 || (meta[m] ?? 0) > 0);

  return (
    <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Recuperación del mes">
      {monedas.map((m) => {
        const equipo = sumar(pagos, m);
        const propio = sumar(mios, m);
        const metaM = meta[m] ?? 0;
        return (
          <div key={m} className="bg-nora-surface text-white rounded-xl p-5 flex flex-col">
            <span className="text-[10px] font-semibold tracking-wider text-nora-sky uppercase">
              {userId ? "Tu recuperado del mes" : "Recuperado del mes"} · {m}
            </span>
            <span className="text-2xl font-semibold mt-1">{formatMonto(userId ? propio : equipo, m)}</span>
            {metaM > 0 ? (
              <>
                <Barra valor={equipo} meta={metaM} />
                <span className="text-xs text-zinc-300 mt-1">
                  {userId ? "Equipo" : "Meta"}: {formatMonto(equipo, m)} de {formatMonto(metaM, m)} ({Math.round((equipo / metaM) * 100)}%)
                  {userId && equipo > 0 && <> · tu aporte {Math.round((propio / equipo) * 100)}%</>}
                </span>
              </>
            ) : (
              <span className="text-xs text-zinc-300 mt-1">{esAdmin ? "Sin meta definida (Configuración)." : "Sin meta definida."}</span>
            )}
          </div>
        );
      })}
      {esAdmin && comision && (
        <>
          <div className="bg-white border border-nora-line rounded-xl p-5 flex flex-col">
            <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Comisión del mes</span>
            <span className="text-2xl font-semibold text-zinc-900 mt-1">{formatPorMoneda(comision.mes)}</span>
            <span className="text-xs text-zinc-500 mt-1">Solo lo calculado; lo «por definir» no suma.</span>
          </div>
          <div className="bg-white border border-nora-line rounded-xl p-5 flex flex-col">
            <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Comisión acumulada</span>
            <span className="text-2xl font-semibold text-zinc-900 mt-1">{formatPorMoneda(comision.acumulada)}</span>
          </div>
        </>
      )}
    </section>
  );
}
