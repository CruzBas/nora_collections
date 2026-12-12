"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BarraSuperior from "@/app/components/barra-superior";
import { Cliente, CuentaCartera, Perfil } from "@/app/components/types";
import { actualizarActivoUsuario, fetchCuentasCartera, registrarUsuario } from "@/lib/appdata";
import { DatosCliente, fetchClientes, fetchUsuariosPortal, guardarCliente } from "@/lib/clientes";
import { formatMonto } from "@/lib/formato";
import { TRAMOS, fetchTramos, guardarTasa } from "@/lib/pagos";

type Aviso = { tipo: "ok" | "error"; texto: string };
const campo = "w-full h-10 px-3 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none";
const etiqueta = "text-xs font-medium text-zinc-600 flex flex-col gap-1";
const VACIO: DatosCliente = { nombre: "", identificacion: "", contactoNombre: "", contactoCorreo: "", contactoTelefono: "", activo: true };

function carteraActiva(cuentas: CuentaCartera[]): string {
  const totales = new Map<string, number>();
  cuentas.filter((c) => c.estado !== "pagada").forEach((c) => totales.set(c.moneda ?? "CRC", (totales.get(c.moneda ?? "CRC") ?? 0) + c.saldoVencido));
  return totales.size ? Array.from(totales, ([m, t]) => formatMonto(t, m)).join(" + ") : formatMonto(0);
}

// Clientes (empresas que asignan cartera) y sus usuarios del portal. Solo admin.
export default function ClientesPage() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [usuarios, setUsuarios] = useState<Perfil[]>([]);
  const [tramos, setTramos] = useState<{ clienteId: string; tramo: string; tasa: number }[]>([]);
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState<{ id: string | null; datos: DatosCliente } | null>(null);
  const [nuevoUsuario, setNuevoUsuario] = useState<{ clienteId: string; email: string; password: string } | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const cargar = useCallback(
    () =>
      Promise.all([fetchClientes(), fetchCuentasCartera(), fetchUsuariosPortal(), fetchTramos()]).then(([c, cu, u, t]) => {
        setClientes(c);
        setCuentas(cu);
        setUsuarios(u);
        setTramos(t);
        setCargando(false);
      }),
    []
  );

  useEffect(() => {
    cargar();
  }, [cargar]);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    if (!editando.datos.nombre.trim()) return setAviso({ tipo: "error", texto: "El cliente necesita un nombre." });
    const { error } = await guardarCliente(editando.id, editando.datos);
    if (error) return setAviso({ tipo: "error", texto: `No se guardó: ${error.message}` });
    setAviso({ tipo: "ok", texto: `Cliente «${editando.datos.nombre.trim()}» guardado.` });
    setEditando(null);
    cargar();
  };

  const crearUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoUsuario) return;
    const { error, aviso: avisoCorreo } = await registrarUsuario({
      email: nuevoUsuario.email.trim(),
      password: nuevoUsuario.password,
      rol: "cliente",
      clienteId: nuevoUsuario.clienteId,
    });
    if (error) return setAviso({ tipo: "error", texto: error });
    setAviso({
      tipo: "ok",
      texto: avisoCorreo ?? `Usuario ${nuevoUsuario.email.trim()} creado. Le llegó un correo para definir su contraseña.`,
    });
    setNuevoUsuario(null);
    cargar();
  };

  const alternarActivo = async (u: Perfil) => {
    if (u.activo && !window.confirm(`¿Desactivar a ${u.email}? Pierde el acceso al portal de inmediato.`)) return;
    const { error } = await actualizarActivoUsuario(u.id, !u.activo);
    setAviso(error ? { tipo: "error", texto: error.message } : { tipo: "ok", texto: `${u.email} ${u.activo ? "desactivado" : "activado"}.` });
    cargar();
  };

  const guardarTramo = async (cliente: Cliente, tramo: string, valor: string, anterior: number | undefined) => {
    const tasa = valor.trim() === "" ? null : Number(valor);
    if (tasa !== null && !(tasa >= 0 && tasa <= 100)) return setAviso({ tipo: "error", texto: "La tasa debe estar entre 0 y 100 %." });
    if (tasa === (anterior ?? null)) return;
    const { error } = await guardarTasa(cliente.id, tramo, tasa);
    setAviso(error
      ? { tipo: "error", texto: `No se guardó la tasa: ${error.message}` }
      : { tipo: "ok", texto: `Comisión de ${cliente.nombre} actualizada. Los pagos con comisión por definir se recalculan solos.` });
    cargar();
  };

  const cambiarDato = <K extends keyof DatosCliente>(k: K, v: DatosCliente[K]) =>
    setEditando((ed) => (ed ? { ...ed, datos: { ...ed.datos, [k]: v } } : ed));

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Clientes" />
      <main className="p-4 md:p-8 flex flex-col gap-5 max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">Clientes</h1>
            <p className="text-sm text-zinc-600">Empresas que asignan su cartera a NÖRA y sus usuarios del portal.</p>
          </div>
          <button type="button" onClick={() => setEditando({ id: null, datos: VACIO })} className="h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-sm font-semibold">
            Nuevo cliente
          </button>
        </div>

        {aviso && (
          <p role={aviso.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
            {aviso.texto}
          </p>
        )}

        {editando && (
          <form onSubmit={guardar} className="bg-white border border-nora-line rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <h2 className="sm:col-span-2 text-base font-semibold text-zinc-900">{editando.id ? "Editar cliente" : "Nuevo cliente"}</h2>
            <label className={etiqueta}>Nombre<input value={editando.datos.nombre} onChange={(e) => cambiarDato("nombre", e.target.value)} className={campo} required /></label>
            <label className={etiqueta}>Cédula jurídica<input value={editando.datos.identificacion ?? ""} onChange={(e) => cambiarDato("identificacion", e.target.value)} className={campo} /></label>
            <label className={etiqueta}>Contacto<input value={editando.datos.contactoNombre ?? ""} onChange={(e) => cambiarDato("contactoNombre", e.target.value)} className={campo} /></label>
            <label className={etiqueta}>Correo del contacto<input type="email" value={editando.datos.contactoCorreo ?? ""} onChange={(e) => cambiarDato("contactoCorreo", e.target.value)} className={campo} /></label>
            <label className={etiqueta}>Teléfono del contacto<input type="tel" value={editando.datos.contactoTelefono ?? ""} onChange={(e) => cambiarDato("contactoTelefono", e.target.value)} className={campo} /></label>
            <label className="flex items-center gap-2 text-sm text-zinc-700 self-end h-10">
              <input type="checkbox" checked={editando.datos.activo} onChange={(e) => cambiarDato("activo", e.target.checked)} className="h-4 w-4 accent-nora-blue" />
              Activo (puede recibir cuentas nuevas)
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button type="button" onClick={() => setEditando(null)} className="h-10 px-4 rounded-lg border border-nora-line text-sm font-semibold">Cancelar</button>
              <button type="submit" className="h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-sm font-semibold">Guardar</button>
            </div>
          </form>
        )}

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : clientes.length === 0 ? (
          <p className="text-sm text-zinc-600">Todavía no hay clientes.</p>
        ) : (
          clientes.map((c) => {
            const suyas = cuentas.filter((x) => x.clienteId === c.id);
            const suyos = usuarios.filter((u) => u.clienteId === c.id);
            return (
              <section key={c.id} className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-900">
                      {c.nombre}
                      {!c.activo && <span className="ml-2 text-xs font-semibold text-zinc-500 bg-zinc-100 rounded-full px-2 py-0.5 align-middle">Inactivo</span>}
                    </h2>
                    <p className="text-sm text-zinc-600">
                      {suyas.filter((x) => x.estado !== "pagada").length} cuenta(s) activa(s) · {carteraActiva(suyas)}
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                      {[c.identificacion, c.contactoNombre, c.contactoCorreo, c.contactoTelefono].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/dashboard-admin/clientes/${c.id}/portal`} className="h-9 px-3 inline-flex items-center rounded-lg border border-nora-line text-sm font-semibold hover:border-nora-blue">Ver portal</Link>
                    <button type="button" onClick={() => setEditando({ id: c.id, datos: { ...c } })} className="h-9 px-3 rounded-lg border border-nora-line text-sm font-semibold hover:border-nora-blue">Editar</button>
                  </div>
                </div>

                <div className="border-t border-nora-line pt-3 flex flex-col gap-2">
                  <h3 className="text-sm font-semibold text-zinc-800">Comisión por antigüedad de la factura</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {TRAMOS.map((t) => {
                      const actual = tramos.find((x) => x.clienteId === c.id && x.tramo === t.clave)?.tasa;
                      return (
                        <label key={t.clave} className={etiqueta}>
                          {t.nombre}
                          <div className="relative">
                            <input
                              type="number" min="0" max="100" step="0.01"
                              defaultValue={actual ?? ""}
                              key={`${c.id}-${t.clave}-${actual ?? ""}`}
                              placeholder="Por definir"
                              onBlur={(e) => guardarTramo(c, t.clave, e.target.value, actual)}
                              className={`${campo} pr-7`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500" aria-hidden>%</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-xs text-zinc-500">Se aplica al monto pagado a capital según los días de atraso de cada factura el día del pago. La tasa queda fija en cada pago.</p>
                </div>

                <div className="border-t border-nora-line pt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-800">Usuarios del portal</h3>
                    {c.activo && (
                      <button type="button" onClick={() => setNuevoUsuario({ clienteId: c.id, email: c.contactoCorreo ?? "", password: "" })} className="text-sm font-semibold text-nora-blue hover:underline">
                        Crear usuario
                      </button>
                    )}
                  </div>
                  {suyos.length === 0 && <p className="text-xs text-zinc-500">Nadie de este cliente tiene acceso al portal todavía.</p>}
                  <ul className="flex flex-col divide-y divide-zinc-100">
                    {suyos.map((u) => (
                      <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                        <span className="text-sm text-zinc-800">{u.email}</span>
                        <button type="button" onClick={() => alternarActivo(u)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${u.activo ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-rose-50 text-rose-700 hover:bg-rose-100"}`}>
                          {u.activo ? "Activo · Desactivar" : "Desactivado · Activar"}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {nuevoUsuario?.clienteId === c.id && (
                    <form onSubmit={crearUsuario} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                      <label className={etiqueta}>Correo<input type="email" required value={nuevoUsuario.email} onChange={(e) => setNuevoUsuario({ ...nuevoUsuario, email: e.target.value })} className={campo} /></label>
                      <label className={etiqueta}>Contraseña temporal<input type="password" required minLength={6} value={nuevoUsuario.password} onChange={(e) => setNuevoUsuario({ ...nuevoUsuario, password: e.target.value })} className={campo} /></label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setNuevoUsuario(null)} className="h-10 px-3 rounded-lg border border-nora-line text-sm font-semibold">Cancelar</button>
                        <button type="submit" className="h-10 px-3 flex-1 rounded-lg bg-nora-blue hover:bg-nora-blue-hover text-white text-sm font-semibold">Crear</button>
                      </div>
                      <p className="sm:col-span-3 text-xs text-zinc-500">Le llega un correo para definir su propia contraseña. Solo verá los totales de {c.nombre}.</p>
                    </form>
                  )}
                </div>
              </section>
            );
          })
        )}
      </main>
    </div>
  );
}
