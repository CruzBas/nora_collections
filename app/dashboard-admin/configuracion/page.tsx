"use client";

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import { EstadoCuenta } from "@/app/components/types";
import { fetchConfiguracion, fetchEstados, guardarConfiguracion } from "@/lib/appdata";
import { META_POR_DEFECTO, MetaMensual } from "@/app/components/panel-recuperacion";
import { formatMonto } from "@/lib/formato";
import {
  Plantilla, ResultadoRapido, actualizarDiasResultado, actualizarPlantilla,
  fetchPlantillas, fetchResultadosRapidos,
} from "@/lib/gestion";

type Aviso = { tipo: "ok" | "error"; texto: string };
const campo = "w-full px-3 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none";

export default function ConfiguracionPage() {
  const [resultados, setResultados] = useState<ResultadoRapido[]>([]);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [estados, setEstados] = useState<EstadoCuenta[]>([]);
  const [meta, setMeta] = useState<MetaMensual | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const cargar = () =>
    Promise.all([fetchResultadosRapidos(), fetchPlantillas(), fetchEstados(true), fetchConfiguracion<MetaMensual>("meta_mensual", META_POR_DEFECTO)]).then(([r, p, e, m]) => {
      setResultados(r);
      setPlantillas(p);
      setEstados(e);
      setMeta({ ...META_POR_DEFECTO, ...m });
    });

  useEffect(() => {
    cargar();
  }, []);

  const guardarDias = async (r: ResultadoRapido, valor: string) => {
    const dias = valor.trim() === "" ? null : Number(valor);
    if (dias !== null && (!Number.isInteger(dias) || dias < 0)) {
      setAviso({ tipo: "error", texto: "Los días deben ser un número entero de 0 en adelante, o vacío para «sin fecha»." });
      return;
    }
    if (dias === r.diasSeguimiento) return;
    const { error } = await actualizarDiasResultado(r.clave, dias);
    setAviso(error
      ? { tipo: "error", texto: `No se guardó «${r.etiqueta}»: ${error.message}` }
      : { tipo: "ok", texto: `«${r.etiqueta}»: seguimiento ${dias === null ? "sin fecha" : `a ${dias} día(s)`}.` });
    cargar();
  };

  const guardarPlantilla = async (e: React.FormEvent<HTMLFormElement>, p: Plantilla) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const asunto = String(form.get("asunto") ?? "").trim();
    const cuerpo = String(form.get("cuerpo") ?? "").trim();
    if (!asunto || !cuerpo) {
      setAviso({ tipo: "error", texto: "La plantilla necesita asunto y cuerpo." });
      return;
    }
    const { error } = await actualizarPlantilla(p.clave, { asunto, cuerpo });
    setAviso(error ? { tipo: "error", texto: `No se guardó: ${error.message}` } : { tipo: "ok", texto: `Plantilla «${p.nombre}» guardada.` });
    cargar();
  };

  const guardarMeta = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const nueva: MetaMensual = {};
    for (const moneda of Object.keys(META_POR_DEFECTO)) {
      const valor = Number(form.get(moneda) || 0);
      if (!(valor >= 0)) return setAviso({ tipo: "error", texto: "La meta debe ser un monto de 0 en adelante." });
      nueva[moneda] = valor;
    }
    const { error } = await guardarConfiguracion("meta_mensual", nueva);
    setAviso(error
      ? { tipo: "error", texto: `No se guardó la meta: ${error.message}` }
      : { tipo: "ok", texto: `Meta mensual: ${Object.entries(nueva).map(([m, v]) => formatMonto(v, m)).join(" y ")}.` });
    cargar();
  };

  const nombreEstado = (clave: string) => estados.find((e) => e.clave === clave)?.nombre ?? clave;

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Configuración" />
      <main className="p-4 md:p-8 flex flex-col gap-6 max-w-4xl">
        <h1 className="text-2xl font-semibold text-zinc-900">Configuración</h1>

        {aviso && (
          <p role={aviso.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
            {aviso.texto}
          </p>
        )}

        {meta && (
          <form onSubmit={guardarMeta} className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Meta mensual de recuperación</h2>
              <p className="text-xs text-zinc-500 mt-1">Meta del equipo por moneda. Se compara con lo recuperado del mes en los dashboards. 0 = sin meta.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Object.keys(META_POR_DEFECTO).map((moneda) => (
                <label key={moneda} className="text-xs text-zinc-600 flex flex-col gap-1">
                  Meta en {moneda === "CRC" ? "colones" : "dólares"} ({moneda})
                  <input name={moneda} type="number" min="0" step="0.01" defaultValue={meta[moneda] ?? 0} className={`${campo} h-10`} />
                </label>
              ))}
            </div>
            <button type="submit" className="self-end h-9 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-sm font-semibold">Guardar meta</button>
          </form>
        )}

        <section className="bg-white border border-nora-line rounded-xl overflow-hidden">
          <div className="p-5 border-b border-nora-line">
            <h2 className="text-base font-semibold text-zinc-900">Resultado rápido</h2>
            <p className="text-xs text-zinc-500 mt-1">Días hasta el próximo seguimiento de cada botón. Vacío = sin fecha. Se guarda al salir del campo.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[480px]">
              <thead>
                <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                  <th className="py-3 px-5">Botón</th>
                  <th className="py-3 px-5">Estado que asigna</th>
                  <th className="py-3 px-5 w-36">Días</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {resultados.map((r) => (
                  <tr key={r.clave}>
                    <td className="py-2 px-5 text-sm font-medium text-zinc-900">{r.etiqueta}</td>
                    <td className="py-2 px-5 text-sm text-zinc-700">
                      {nombreEstado(r.estado)}
                      {r.sinRetroceso && <span className="block text-[11px] text-zinc-500">No baja una cuenta que ya avanzó</span>}
                    </td>
                    <td className="py-2 px-5">
                      <input
                        type="number"
                        min="0"
                        defaultValue={r.diasSeguimiento ?? ""}
                        placeholder="Sin fecha"
                        aria-label={`Días de seguimiento de ${r.etiqueta}`}
                        onBlur={(e) => guardarDias(r, e.target.value)}
                        className={`${campo} h-10`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Plantillas de correo</h2>
            <p className="text-xs text-zinc-500 mt-1">Variables disponibles: {"{deudor}"}, {"{saldo}"}, {"{cliente}"} y {"{collector}"}.</p>
          </div>
          {plantillas.map((p) => (
            <form key={p.clave} onSubmit={(e) => guardarPlantilla(e, p)} className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-zinc-900">{p.nombre}</h3>
              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                Asunto
                <input name="asunto" defaultValue={p.asunto} className={`${campo} h-10`} />
              </label>
              <label className="text-xs text-zinc-600 flex flex-col gap-1">
                Cuerpo
                <textarea name="cuerpo" defaultValue={p.cuerpo} rows={6} className={`${campo} py-2`} />
              </label>
              <button type="submit" className="self-end h-9 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-sm font-semibold">Guardar</button>
            </form>
          ))}
        </section>
      </main>
    </div>
  );
}
