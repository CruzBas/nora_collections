"use client";

import { useEffect, useState } from "react";
import { CANALES, Canal, ResultadoGestion, ResultadoRapido, deshacerGestion, registrarGestion } from "@/lib/gestion";
import { formatFecha } from "@/lib/formato";

interface Props {
  cuentaId: string;
  resultados: ResultadoRapido[];
  nombreEstado: (clave: string | null) => string;
  bloqueado: string | null;
  onCambio: () => void;
}

type Aviso = { tipo: "ok" | "error"; texto: string };

// Un toque guarda la gestión, cambia el estado y programa el seguimiento.
// Después aparece «Deshacer» durante 10 segundos.
export default function ResultadoRapidoPanel({ cuentaId, resultados, nombreEstado, bloqueado, onCambio }: Props) {
  const [canal, setCanal] = useState<Canal>("llamada");
  const [guardando, setGuardando] = useState<string | null>(null);
  const [ultima, setUltima] = useState<ResultadoGestion | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  useEffect(() => {
    if (!ultima) return;
    const t = window.setTimeout(() => setUltima(null), 10_000);
    return () => window.clearTimeout(t);
  }, [ultima]);

  const tocar = async (r: ResultadoRapido) => {
    setGuardando(r.clave);
    setAviso(null);
    const { data, error } = await registrarGestion({ cuentaId, canal, resultado: r.clave });
    setGuardando(null);
    if (error || !data) {
      setAviso({ tipo: "error", texto: `No se guardó: ${error?.message ?? "error desconocido"}` });
      return;
    }
    setUltima(data);
    const cambio = data.estadoAnterior === data.estadoNuevo
      ? `sigue en «${nombreEstado(data.estadoNuevo)}»`
      : `pasó a «${nombreEstado(data.estadoNuevo)}»`;
    setAviso({
      tipo: "ok",
      texto: `«${r.etiqueta}» guardado: ${cambio}. Seguimiento: ${data.seguimientoNuevo ? formatFecha(data.seguimientoNuevo) : "sin fecha"}.`,
    });
    onCambio();
  };

  const deshacer = async () => {
    if (!ultima) return;
    const { error } = await deshacerGestion(ultima.actividadId);
    setUltima(null);
    if (error) {
      setAviso({ tipo: "error", texto: `No se pudo deshacer: ${error.message}` });
      return;
    }
    setAviso({ tipo: "ok", texto: `Deshecho: vuelve a «${nombreEstado(ultima.estadoAnterior)}».` });
    onCambio();
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-4 md:p-5 flex flex-col gap-3" aria-label="Resultado rápido">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-zinc-900">Resultado rápido</h2>
        <label className="flex items-center gap-2 text-xs text-zinc-600">
          Canal
          <select
            value={canal}
            onChange={(e) => setCanal(e.target.value as Canal)}
            className="h-9 rounded-lg border border-nora-line bg-white px-2 text-sm text-zinc-800"
          >
            {CANALES.map((c) => <option key={c.valor} value={c.valor}>{c.etiqueta}</option>)}
          </select>
        </label>
      </div>

      {bloqueado ? (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{bloqueado}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {resultados.map((r) => (
            <button
              key={r.clave}
              type="button"
              disabled={guardando !== null}
              onClick={() => tocar(r)}
              className="min-h-11 px-3 py-2 rounded-lg border border-nora-line bg-white text-sm font-medium text-zinc-800 hover:border-nora-blue hover:text-nora-blue disabled:opacity-50 transition-colors"
            >
              {guardando === r.clave ? "Guardando..." : r.etiqueta}
            </button>
          ))}
        </div>
      )}

      {aviso && (
        <div
          role={aviso.tipo === "error" ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-2 text-xs font-medium p-3 rounded-lg border ${aviso.tipo === "ok"
            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
            : "bg-red-50 text-red-700 border-red-200"}`}
        >
          <span>{aviso.texto}</span>
          {ultima && aviso.tipo === "ok" && (
            <button type="button" onClick={deshacer} className="font-semibold underline text-emerald-900">
              Deshacer
            </button>
          )}
        </div>
      )}
    </section>
  );
}
