"use client";

import { useEffect, useMemo, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import { Perfil } from "@/app/components/types";
import { fetchAuditoria, fetchTodosLosPerfiles, RegistroAuditoria } from "@/lib/appdata";

const TABLAS: Record<string, string> = {
  cuenta_cartera: "Cuenta",
  historial_pagos: "Pago",
  profiles: "Usuario",
  estados_cuenta: "Estado",
  configuracion: "Configuración",
  comision_tramos: "Comisión",
  clientes: "Cliente",
  actividades: "Actividad",
  facturas: "Factura",
};

const ACCIONES: Record<string, string> = { INSERT: "Creó", UPDATE: "Cambió", DELETE: "Eliminó" };

const valor = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

function Cambios({ registro }: { registro: RegistroAuditoria }) {
  const claves = Array.from(new Set([...Object.keys(registro.antes ?? {}), ...Object.keys(registro.despues ?? {})]))
    .filter((k) => !["created_at", "updated_at"].includes(k));
  return (
    <ul className="flex flex-col gap-0.5">
      {claves.slice(0, 8).map((k) => (
        <li key={k} className="text-xs text-zinc-600 break-all">
          <span className="font-semibold text-zinc-800">{k}</span>:{" "}
          {registro.accion === "UPDATE"
            ? <>{valor(registro.antes?.[k])} → {valor(registro.despues?.[k])}</>
            : valor((registro.despues ?? registro.antes)?.[k])}
        </li>
      ))}
    </ul>
  );
}

export default function AuditoriaPage() {
  const [registros, setRegistros] = useState<RegistroAuditoria[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [filtro, setFiltro] = useState("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    Promise.all([fetchAuditoria(300), fetchTodosLosPerfiles()]).then(([r, p]) => {
      setRegistros(r);
      setPerfiles(p);
      setCargando(false);
    });
  }, []);

  const nombrePor = useMemo(() => new Map(perfiles.map((p) => [p.id, p.nombre || p.email])), [perfiles]);
  const visibles = filtro ? registros.filter((r) => r.tabla === filtro) : registros;

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Auditoría" />
      <main className="p-4 md:p-8 flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">Registro de cambios</h1>
            <p className="text-sm text-zinc-600">Quién cambió estados, montos, pagos, permisos y comisiones, y cuándo. Últimos 300.</p>
          </div>
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            aria-label="Filtrar por tipo"
            className="h-10 rounded-lg border border-nora-line bg-white px-3 text-sm"
          >
            <option value="">Todos los tipos</option>
            {Object.entries(TABLAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : visibles.length === 0 ? (
          <p className="text-sm text-zinc-500">Todavía no hay cambios registrados.</p>
        ) : (
          <div className="bg-white border border-nora-line rounded-xl overflow-x-auto">
            <table className="w-full text-left min-w-[640px]">
              <thead>
                <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Usuario</th>
                  <th className="py-3 px-4">Acción</th>
                  <th className="py-3 px-4">Cambios</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibles.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-3 px-4 text-xs text-zinc-600 whitespace-nowrap">
                      {new Date(r.fecha).toLocaleString("es-CR", { dateStyle: "short", timeStyle: "short" })}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-zinc-800">
                      {r.usuario ? nombrePor.get(r.usuario) ?? r.usuario : "Sistema"}
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-700 whitespace-nowrap">
                      {ACCIONES[r.accion] ?? r.accion} {TABLAS[r.tabla] ?? r.tabla}
                    </td>
                    <td className="py-3 px-4"><Cambios registro={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
