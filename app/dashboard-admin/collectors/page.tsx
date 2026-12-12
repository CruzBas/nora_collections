"use client"

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import TablaRendimientoCollectors from "@/app/components/tabla-rendimiento-collectors";
import ModalDetalleCollector from "@/app/components/modal-detalle-collector";
import ModalRegistrarUsuario from "@/app/components/modal-registrar-usuario";
import { Perfil, RendimientoCollector, Rol } from "@/app/components/types";
import { fetchRendimientoCollectors, fetchTodosLosPerfiles, actualizarRolUsuario, getCurrentUserId, actualizarActivoUsuario, fetchConfiguracion, guardarConfiguracion } from "@/lib/appdata";
import { formatPorMoneda } from "@/lib/formato";

export default function CollectorsAdmin() {
  const [rendimiento, setRendimiento] = useState<RendimientoCollector[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [miId, setMiId] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [collectorDetalle, setCollectorDetalle] = useState<RendimientoCollector | null>(null);
  const [mostrarRegistro, setMostrarRegistro] = useState(false);
  const [vistaTodas, setVistaTodas] = useState(true);
  const [mensaje, setMensaje] = useState<{ tipo: "success" | "error"; texto: string } | null>(null);

  const cargarDatos = async () => {
    const [rendimientoData, perfilesData, userId, todas] = await Promise.all([
      fetchRendimientoCollectors(),
      fetchTodosLosPerfiles(),
      getCurrentUserId(),
      fetchConfiguracion<boolean>("collectors_ven_todas", true),
    ]);
    setVistaTodas(todas);
    setRendimiento(rendimientoData);
    // Los usuarios del portal se gestionan en Clientes.
    setPerfiles(perfilesData.filter((p) => p.rol !== "cliente"));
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

  const handleActivo = async (p: Perfil) => {
    const activo = !p.activo;
    if (!activo && !window.confirm(`¿Desactivar a ${p.nombre || p.email}? Pierde el acceso de inmediato; su historial se conserva.`)) return;
    setMensaje(null);
    const { error } = await actualizarActivoUsuario(p.id, activo);
    if (error) {
      setMensaje({ tipo: "error", texto: error.message });
      return;
    }
    setMensaje({ tipo: "success", texto: `${p.nombre || p.email} quedó ${activo ? "activo" : "desactivado"}.` });
    cargarDatos();
  };

  const handleVistaTodas = async (valor: boolean) => {
    setMensaje(null);
    setVistaTodas(valor);
    const { error } = await guardarConfiguracion("collectors_ven_todas", valor);
    if (error) {
      setVistaTodas(!valor);
      setMensaje({ tipo: "error", texto: `No se pudo guardar el ajuste: ${error.message}` });
      return;
    }
    setMensaje({ tipo: "success", texto: valor ? "Cada collector ve todas las cuentas." : "Cada collector ve solo sus cuentas asignadas." });
  };

  // Totales agregados para la tarjeta resumen
  const totalCartera = formatPorMoneda(rendimiento.map((r) => ({ moneda: r.moneda, monto: r.montoCartera })));
  const totalRecuperado = formatPorMoneda(rendimiento.map((r) => ({ moneda: r.moneda, monto: r.montoRecuperado })));
  const totalRiesgo = rendimiento.reduce((acc, r) => acc + r.cuentasRiesgo, 0);


  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Collectors" />
      <main className="p-8 flex flex-col flex-1 gap-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Collectors</h1>
          <h3 className="text-md text-zinc-900">
            Rendimiento, roles, clientes y facturas de cada collector.
          </h3>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : (
          <>
            <div className="flex flex-row flex-wrap gap-4">
              <div className="bg-white border-t-[3px] border-t-nora-blue border-x border-b border-nora-line rounded-xl p-5 flex flex-col gap-1 w-[240px]">
                <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Monto en cartera</span>
                <span className="text-2xl font-semibold text-zinc-950">{totalCartera}</span>
              </div>
              <div className="bg-white border-t-[3px] border-t-emerald-500 border-x border-b border-nora-line rounded-xl p-5 flex flex-col gap-1 w-[240px]">
                <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Monto recuperado</span>
                <span className="text-2xl font-semibold text-zinc-950">{totalRecuperado}</span>
              </div>
              <div className="bg-white border-t-[3px] border-t-rose-500 border-x border-b border-nora-line rounded-xl p-5 flex flex-col gap-1 w-[240px]">
                <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">Cuentas en riesgo</span>
                <span className="text-2xl font-semibold text-zinc-950">{totalRiesgo}</span>
              </div>
            </div>

            <TablaRendimientoCollectors
              rendimiento={rendimiento}
              onVerDetalle={(collector) => setCollectorDetalle(collector)}
            />

            {mensaje && (
              <p role={mensaje.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${mensaje.tipo === "success" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
                {mensaje.texto}
              </p>
            )}

            {/* Gestión de roles */}
            <section className="bg-white border border-nora-line rounded-xl shadow-sm overflow-hidden">
              <div className="p-6 border-b border-nora-line flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-zinc-900">Usuarios y roles</h3>
                  <p className="text-xs text-zinc-500 mt-1">
                    Cambia roles y activa o desactiva usuarios. Un usuario desactivado pierde el acceso de inmediato.
                  </p>
                  <label className="mt-3 flex items-center gap-2 text-xs font-medium text-zinc-700">
                    <input
                      type="checkbox"
                      checked={vistaTodas}
                      onChange={(e) => handleVistaTodas(e.target.checked)}
                      className="h-4 w-4 accent-nora-blue"
                    />
                    Cada collector ve todas las cuentas (si se desmarca, solo las asignadas)
                  </label>
                </div>
                <button
                  onClick={() => setMostrarRegistro(true)}
                  className="flex items-center gap-2 h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-xs font-semibold uppercase tracking-wide transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-base">person_add</span>
                  Registrar usuario
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-zinc-50/50 border-b border-nora-line text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                      <th className="py-4 px-6">Usuario</th>
                      <th className="py-4 px-6">Rol</th>
                      <th className="py-4 px-6">Acceso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {perfiles.map((p) => (
                      <tr key={p.id} className="hover:bg-zinc-50/30 transition-colors">
                        <td className="py-3 px-6 text-sm font-semibold text-zinc-800">{p.nombre || p.email}</td>
                        <td className="py-3 px-6">
                          {p.id === miId ? (
                            <span className="text-xs font-semibold text-zinc-400 uppercase">{p.rol} (tú)</span>
                          ) : (
                            <select
                              value={p.rol}
                              onChange={(e) => handleCambiarRol(p.id, e.target.value as Rol)}
                              className="rounded-lg border border-nora-line bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 focus:outline-none focus:ring-2 focus:ring-nora-blue"
                            >
                              <option value="collector">Collector</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-6">
                          {p.id === miId ? (
                            <span className="text-xs text-zinc-400">—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleActivo(p)}
                              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${p.activo
                                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "bg-rose-50 text-rose-700 hover:bg-rose-100"}`}
                            >
                              {p.activo ? "Activo · Desactivar" : "Desactivado · Activar"}
                            </button>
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
