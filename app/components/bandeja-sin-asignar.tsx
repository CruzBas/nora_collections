"use client";

import { useCallback, useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import { CuentaCartera } from "@/app/components/types";
import { fetchCuentasCartera } from "@/lib/appdata";
import { Actividad, asignarActividad, buscarCuentas, fetchSinAsignar } from "@/lib/gestion";
import { formatFechaHora, formatMonto } from "@/lib/formato";

type Aviso = { tipo: "ok" | "error"; texto: string };

function Asignador({ actividad, candidatas, onAsignar }: { actividad: Actividad; candidatas: CuentaCartera[]; onAsignar: (cuenta: CuentaCartera) => void }) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<CuentaCartera[]>([]);

  useEffect(() => {
    const t = window.setTimeout(() => buscarCuentas(texto).then(setResultados), 250);
    return () => window.clearTimeout(t);
  }, [texto]);

  const opciones = texto.trim().length >= 2 ? resultados : candidatas;
  return (
    <div className="flex flex-col gap-2">
      {candidatas.length > 1 && !texto && <p className="text-xs text-amber-800">Coincide con {candidatas.length} cuentas: elige la correcta.</p>}
      <input
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Buscar deudor por nombre, cédula, teléfono o correo"
        aria-label={`Buscar cuenta para el ${actividad.tipo}`}
        className="h-10 px-3 border border-nora-line rounded-lg text-sm outline-none focus:border-nora-blue"
      />
      {opciones.length > 0 && (
        <ul className="flex flex-col gap-1">
          {opciones.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onAsignar(c)} className="w-full text-left px-3 py-2 rounded-lg border border-nora-line hover:border-nora-blue text-sm">
                <span className="font-medium text-zinc-900">{c.cliente}</span>
                <span className="text-zinc-500"> · {[c.telefono, c.correo].filter(Boolean).join(" · ") || "sin contacto"} · {formatMonto(c.saldoVencido, c.moneda)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Correos y llamadas que no coincidieron con una sola cuenta. Al asignarlos,
// pasan al historial del deudor.
export default function BandejaSinAsignar() {
  const [eventos, setEventos] = useState<Actividad[]>([]);
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const cargar = useCallback(
    () =>
      Promise.all([fetchSinAsignar(), fetchCuentasCartera()]).then(([e, c]) => {
        setEventos(e);
        setCuentas(c);
        setCargando(false);
      }),
    []
  );

  useEffect(() => {
    cargar();
  }, [cargar]);

  const asignar = async (a: Actividad, c: CuentaCartera) => {
    const { error } = await asignarActividad(a.id, c.id);
    setAviso(error ? { tipo: "error", texto: error.message } : { tipo: "ok", texto: `Asignado a ${c.cliente}.` });
    cargar();
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Sin asignar" />
      <main className="p-4 md:p-8 flex flex-col gap-5 max-w-4xl">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Sin asignar</h1>
          <p className="text-sm text-zinc-600">Correos y llamadas registrados solos que no coincidieron con una cuenta, o que coincidieron con varias.</p>
        </div>

        {aviso && (
          <p role={aviso.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
            {aviso.texto}
          </p>
        )}

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : eventos.length === 0 ? (
          <p className="text-sm text-zinc-600 bg-white border border-nora-line rounded-xl p-5">No hay nada pendiente de asignar.</p>
        ) : (
          eventos.map((a) => {
            const datos = (a.datos ?? {}) as { contacto?: string; candidatos?: string[]; duracion_segundos?: number };
            const candidatas = cuentas.filter((c) => datos.candidatos?.includes(c.id));
            return (
              <section key={a.id} className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900">
                      <span className="material-symbols-outlined text-base align-middle mr-1" aria-hidden>{a.tipo === "correo" ? "mail" : "call"}</span>
                      {a.tipo === "correo" ? "Correo" : "Llamada"} ({a.origen === "outlook" ? "Outlook" : "Ring"}) · {datos.contacto ?? "sin contacto"}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      {formatFechaHora(a.fecha)}
                      {datos.duracion_segundos !== undefined && ` · ${Math.floor(datos.duracion_segundos / 60)} min ${datos.duracion_segundos % 60} s`}
                    </p>
                  </div>
                </div>
                {a.texto && <p className="text-sm text-zinc-700 whitespace-pre-line">{a.texto}</p>}
                <Asignador actividad={a} candidatas={candidatas} onAsignar={(c) => asignar(a, c)} />
              </section>
            );
          })
        )}
      </main>
    </div>
  );
}
