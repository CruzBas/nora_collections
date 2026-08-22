"use client"

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import TablaRendimientoCollectors from "@/app/components/tabla-rendimiento-collectors";
import ModalDetalleCollector from "@/app/components/modal-detalle-collector";
import ModalRegistrarUsuario from "@/app/components/modal-registrar-usuario";
import { Perfil, RendimientoCollector, Rol } from "@/app/components/types";
import { fetchRendimientoCollectors, fetchTodosLosPerfiles, actualizarRolUsuario, getCurrentUserId } from "@/lib/appdata";

export default function CollectorsAdmin() {
  const [rendimiento, setRendimiento] = useState<RendimientoCollector[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [miId, setMiId] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [collectorDetalle, setCollectorDetalle] = useState<RendimientoCollector | null>(null);
  const [mostrarRegistro, setMostrarRegistro] = useState(false);

  const cargarDatos = async () => {
    const [rendimientoData, perfilesData, userId] = await Promise.all([
      fetchRendimientoCollectors(),
      fetchTodosLosPerfiles(),
      getCurrentUserId(),
    ]);
    setRendimiento(rendimientoData);
    setPerfiles(perfilesData);
    setMiId(userId);
    setCargando(false);
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const handleCambiarRol = async (userId: string, rol: Rol) => {
    // Optimistic update
    setPerfiles((prev) => prev.map((p) => (p.id === userId ? { ...p, rol } : p)));
    const { error } = await actualizarRolUsuario(userId, rol);
    if (error) {
      // revertir si falla
      cargarDatos();
      return;
    }
    // Si alguien pasa a admin o de admin a collector, el reporte de rendimiento cambia
    cargarDatos();
  };

  // Totales agregados para la tarjeta resumen
  const totalCartera = rendimiento.reduce((acc, r) => acc + r.montoCartera, 0);
  const totalRecuperado = rendimiento.reduce((acc, r) => acc + r.montoRecuperado, 0);
  const totalRiesgo = rendimiento.reduce((acc, r) => acc + r.cuentasRiesgo, 0);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(val);

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-slate-50/50 text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Collectors" />
      <main className="p-8 flex flex-col flex-1 gap-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Collectors</h1>
          <h3 className="text-md text-zinc-900">
            Rendimiento, roles, clientes y facturas de cada collector.
          </h3>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : (
          <>
            <div className="flex flex-row flex-wrap gap-4">
              <div className="bg-white border-t-[3px] border-t-blue-600 border-x border-b border-zinc-200/80 rounded-xl p-5 flex flex-col gap-1 w-[240px]">
                <span className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">Monto en cartera</span>
                <span className="text-2xl font-extrabold text-zinc-950">{formatCurrency(totalCartera)}</span>
              </div>
              <div className="bg-white border-t-[3px] border-t-emerald-500 border-x border-b border-zinc-200/80 rounded-xl p-5 flex flex-col gap-1 w-[240px]">
                <span className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">Monto recuperado</span>
                <span className="text-2xl font-extrabold text-zinc-950">{formatCurrency(totalRecuperado)}</span>
              </div>
              <div className="bg-white border-t-[3px] border-t-rose-500 border-x border-b border-zinc-200/80 rounded-xl p-5 flex flex-col gap-1 w-[240px]">
                <span className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">Cuentas en riesgo</span>
                <span className="text-2xl font-extrabold text-zinc-950">{totalRiesgo}</span>
              </div>
            </div>

            <TablaRendimientoCollectors
              rendimiento={rendimiento}
              onVerDetalle={(collector) => setCollectorDetalle(collector)}
            />

            {/* Gestión de roles */}
            <section className="bg-white border border-zinc-200/80 rounded-xl shadow-sm overflow-hidden">
              <div className="p-6 border-b border-zinc-200 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-zinc-900">Usuarios y roles</h3>
                  <p className="text-xs text-zinc-500 mt-1">
                    Promueve a un collector a administrador, o vuelve a bajarlo a collector.
                  </p>
                </div>
                <button
                  onClick={() => setMostrarRegistro(true)}
                  className="flex items-center gap-2 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-base">person_add</span>
                  Registrar usuario
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-zinc-50/50 border-b border-zinc-200 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                      <th className="py-4 px-6">Usuario</th>
                      <th className="py-4 px-6">Rol</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {perfiles.map((p) => (
                      <tr key={p.id} className="hover:bg-zinc-50/30 transition-colors">
                        <td className="py-3 px-6 text-sm font-semibold text-zinc-800">{p.nombre || p.email}</td>
                        <td className="py-3 px-6">
                          {p.id === miId ? (
                            <span className="text-xs font-bold text-zinc-400 uppercase">{p.rol} (tú)</span>
                          ) : (
                            <select
                              value={p.rol}
                              onChange={(e) => handleCambiarRol(p.id, e.target.value as Rol)}
                              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="collector">Collector</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {collectorDetalle && (
        <ModalDetalleCollector collector={collectorDetalle} onClose={() => setCollectorDetalle(null)} />
      )}

      {mostrarRegistro && (
        <ModalRegistrarUsuario
          onClose={() => setMostrarRegistro(false)}
          onRegistrado={cargarDatos}
        />
      )}
    </div>
  );
}
