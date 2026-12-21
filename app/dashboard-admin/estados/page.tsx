"use client";

import { useEffect, useState } from "react";
import BarraSuperior from "@/app/components/barra-superior";
import { EstadoCuenta } from "@/app/components/types";
import { fetchEstados, crearEstado, actualizarEstado } from "@/lib/appdata";

type Mensaje = { tipo: "success" | "error"; texto: string };

const describirError = (error: Error) =>
  (error as Error & { code?: string }).code === "23505"
    ? "Ya existe un estado con ese nombre."
    : error.message;

const campo =
  "w-full h-10 px-3 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all";

export default function EstadosPage() {
  const [estados, setEstados] = useState<EstadoCuenta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);

  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [guardando, setGuardando] = useState(false);

  const recargar = () =>
    fetchEstados(true).then((data) => {
      setEstados(data);
      setCargando(false);
    });

  useEffect(() => {
    recargar();
  }, []);

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setGuardando(true);
    setMensaje(null);
    const orden = Math.max(0, ...estados.map((est) => est.orden)) + 10;
    const { error } = await crearEstado({ nombre, descripcion, orden });
    setGuardando(false);
    if (error) {
      setMensaje({ tipo: "error", texto: `No se pudo agregar el estado: ${describirError(error)}` });
      return;
    }
    setMensaje({ tipo: "success", texto: `Estado «${nombre.trim()}» agregado.` });
    setNombre("");
    setDescripcion("");
    recargar();
  };

  const guardarCambio = async (
    estado: EstadoCuenta,
    cambios: Partial<Pick<EstadoCuenta, "nombre" | "descripcion" | "orden" | "activo">>
  ) => {
    setMensaje(null);
    const { error } = await actualizarEstado(estado.clave, cambios);
    if (error) {
      setMensaje({ tipo: "error", texto: `No se pudo guardar «${estado.nombre}»: ${describirError(error)}` });
    } else {
      setMensaje({ tipo: "success", texto: `«${cambios.nombre ?? estado.nombre}» guardado.` });
    }
    recargar();
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Estados" />
      <main className="p-8 flex flex-col flex-1 gap-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Estados de cuenta</h1>
          <h3 className="text-md text-zinc-900">
            Cada cuenta tiene un solo estado. Los estados del sistema no se desactivan; los demás se
            pueden desactivar para dejar de usarlos.
          </h3>
        </div>

        {mensaje && (
          <p
            role={mensaje.tipo === "error" ? "alert" : "status"}
            className={`text-xs font-medium p-3 rounded-lg border ${mensaje.tipo === "success"
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-red-50 text-red-700 border-red-200"
              }`}
          >
            {mensaje.texto}
          </p>
        )}

        <form
          onSubmit={handleCrear}
          className="bg-white border border-nora-line rounded-xl p-5 flex flex-col md:flex-row gap-3 md:items-end"
        >
          <label className="flex flex-col gap-1.5 md:w-64">
            <span className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Nuevo estado</span>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" required className={campo} />
          </label>
          <label className="flex flex-col gap-1.5 flex-1">
            <span className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Cuándo se usa</span>
            <input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Descripción" className={campo} />
          </label>
          <button
            type="submit"
            disabled={guardando || !nombre.trim()}
            className="h-10 px-5 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/60 text-white font-semibold text-sm transition-colors"
          >
            {guardando ? "Agregando..." : "Agregar"}
          </button>
        </form>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : (
          <div className="bg-white border border-nora-line rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                  <th className="py-3 px-4 w-20">Orden</th>
                  <th className="py-3 px-4">Nombre</th>
                  <th className="py-3 px-4">Cuándo se usa</th>
                  <th className="py-3 px-4 w-28 text-center">Activo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {estados.map((estado) => (
                  <tr key={estado.clave} className={estado.activo ? "" : "opacity-60"}>
                    <td className="py-2 px-4">
                      <input
                        type="number"
                        defaultValue={estado.orden}
                        aria-label={`Orden de ${estado.nombre}`}
                        onBlur={(e) => {
                          const orden = Number(e.target.value);
                          if (Number.isFinite(orden) && orden !== estado.orden) guardarCambio(estado, { orden });
                        }}
                        className={campo}
                      />
                    </td>
                    <td className="py-2 px-4">
                      <div className="flex items-center gap-2">
                        <input
                          defaultValue={estado.nombre}
                          aria-label={`Nombre de ${estado.nombre}`}
                          onBlur={(e) => {
                            const valor = e.target.value.trim();
                            if (!valor) e.target.value = estado.nombre;
                            else if (valor !== estado.nombre) guardarCambio(estado, { nombre: valor });
                          }}
                          className={campo}
                        />
                        {estado.esSistema && (
                          <span className="text-[10px] font-semibold text-nora-blue bg-blue-50 px-2 py-0.5 rounded-full">
                            Sistema
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-4">
                      <input
                        defaultValue={estado.descripcion ?? ""}
                        aria-label={`Descripción de ${estado.nombre}`}
                        onBlur={(e) => {
                          const valor = e.target.value.trim() || null;
                          if (valor !== estado.descripcion) guardarCambio(estado, { descripcion: valor });
                        }}
                        className={campo}
                      />
                    </td>
                    <td className="py-2 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={estado.activo}
                        disabled={estado.esSistema}
                        title={estado.esSistema ? "Los estados del sistema no se desactivan" : undefined}
                        aria-label={`${estado.nombre} activo`}
                        onChange={(e) => guardarCambio(estado, { activo: e.target.checked })}
                        className="h-4 w-4 accent-nora-blue disabled:cursor-not-allowed"
                      />
                    </td>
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
