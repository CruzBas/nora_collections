"use client";

import { useEffect, useState } from "react";
import { crearCuenta, editarCuenta, fetchEstados, DatosCuenta } from "@/lib/appdata";
import { fetchClientes } from "@/lib/clientes";
import { Cliente, CuentaCartera, EstadoCuenta, ESTADO_NUEVA, Perfil } from "@/app/components/types";

interface Props {
  collectors: Perfil[];
  onCreada: () => void;
  cuentaParaEditar?: CuentaCartera | null;
  onCancelarEdicion?: () => void;
}

const campo = "w-full h-11 px-3 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none";
const etiqueta = "text-xs font-medium text-zinc-600 flex flex-col gap-1.5";

function datosIniciales(c?: CuentaCartera | null, clientePorDefecto = ""): DatosCuenta {
  return {
    cliente: c?.cliente ?? "",
    clienteId: c?.clienteId ?? clientePorDefecto,
    cedula: c?.cedula ?? "",
    telefono: c?.telefono ?? "",
    correo: c?.correo ?? "",
    moneda: c?.moneda ?? "CRC",
    saldoVencido: c?.saldoVencido ?? 0,
    collectorId: c?.collectorId ?? "",
    estado: c?.estado ?? ESTADO_NUEVA,
  };
}

// Alta y edición de cuentas (solo admin). La mora y el último pago no se
// escriben a mano: salen de las facturas y los pagos.
export default function NuevaCuentaForm({ collectors, onCreada, cuentaParaEditar, onCancelarEdicion }: Props) {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [estados, setEstados] = useState<EstadoCuenta[]>([]);
  const [datos, setDatos] = useState<DatosCuenta>(() => datosIniciales(cuentaParaEditar));
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "success" | "error"; texto: string } | null>(null);

  useEffect(() => {
    Promise.all([fetchClientes(true), fetchEstados()]).then(([c, e]) => {
      setClientes(c);
      setEstados(e);
      // Con un solo cliente activo, se preselecciona.
      if (c.length === 1) setDatos((d) => (d.clienteId ? d : { ...d, clienteId: c[0].id }));
    });
  }, []);

  const cambiar = <K extends keyof DatosCuenta>(k: K, v: DatosCuenta[K]) => setDatos((d) => ({ ...d, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!datos.cliente.trim()) return setMensaje({ tipo: "error", texto: "Escribe el nombre del deudor." });
    if (!datos.clienteId) return setMensaje({ tipo: "error", texto: "Elige el cliente al que pertenece la cuenta." });
    if (!(datos.saldoVencido >= 0)) return setMensaje({ tipo: "error", texto: "El saldo no puede ser negativo." });

    const limpio: DatosCuenta = {
      ...datos,
      cliente: datos.cliente.trim(),
      cedula: datos.cedula?.trim() || null,
      telefono: datos.telefono?.trim() || null,
      correo: datos.correo?.trim() || null,
      collectorId: datos.collectorId || null,
    };
    setGuardando(true);
    setMensaje(null);
    const { error } = cuentaParaEditar ? await editarCuenta(cuentaParaEditar.id, limpio) : await crearCuenta(limpio);
    setGuardando(false);
    if (error) return setMensaje({ tipo: "error", texto: `No se guardó: ${error.message}` });

    setMensaje({ tipo: "success", texto: cuentaParaEditar ? "Cuenta actualizada." : "Cuenta creada." });
    if (!cuentaParaEditar) setDatos(datosIniciales(null, clientes.length === 1 ? clientes[0].id : ""));
    onCreada();
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900">{cuentaParaEditar ? `Editar ${cuentaParaEditar.cliente}` : "Nueva cuenta"}</h2>
        {onCancelarEdicion && (
          <button type="button" onClick={onCancelarEdicion} className="text-sm text-zinc-600 hover:underline">Cerrar</button>
        )}
      </div>

      {mensaje && (
        <p role={mensaje.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${mensaje.tipo === "success" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
          {mensaje.texto}
        </p>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label className={etiqueta}>
          Deudor
          <input value={datos.cliente} onChange={(e) => cambiar("cliente", e.target.value)} className={campo} required />
        </label>
        <label className={etiqueta}>
          Cliente
          <select value={datos.clienteId} onChange={(e) => cambiar("clienteId", e.target.value)} className={campo} required>
            <option value="">Elige un cliente</option>
            {cuentaParaEditar?.clienteId && !clientes.some((c) => c.id === cuentaParaEditar.clienteId) && (
              <option value={cuentaParaEditar.clienteId}>{cuentaParaEditar.clienteNombre}</option>
            )}
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        <label className={etiqueta}>
          Identificación
          <input value={datos.cedula ?? ""} onChange={(e) => cambiar("cedula", e.target.value)} className={campo} />
        </label>
        <label className={etiqueta}>
          Teléfono
          <input type="tel" value={datos.telefono ?? ""} onChange={(e) => cambiar("telefono", e.target.value)} placeholder="8888 8888" className={campo} />
        </label>
        <label className={etiqueta}>
          Correo
          <input type="email" value={datos.correo ?? ""} onChange={(e) => cambiar("correo", e.target.value)} className={campo} />
        </label>
        <label className={etiqueta}>
          Collector
          <select value={datos.collectorId ?? ""} onChange={(e) => cambiar("collectorId", e.target.value)} className={campo}>
            <option value="">Sin asignar</option>
            {collectors.map((c) => <option key={c.id} value={c.id}>{c.nombre || c.email}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <label className={`${etiqueta} w-28`}>
            Moneda
            <select value={datos.moneda} onChange={(e) => cambiar("moneda", e.target.value)} disabled={!!cuentaParaEditar} className={`${campo} disabled:bg-zinc-100`}>
              <option value="CRC">₡ CRC</option>
              <option value="USD">$ USD</option>
            </select>
          </label>
          <label className={`${etiqueta} flex-1`}>
            {cuentaParaEditar ? "Saldo (cambia con facturas y pagos)" : "Saldo inicial"}
            <input type="number" min="0" step="0.01" value={datos.saldoVencido} onChange={(e) => cambiar("saldoVencido", Number(e.target.value))} disabled={!!cuentaParaEditar} className={`${campo} disabled:bg-zinc-100`} />
          </label>
        </div>
        <label className={etiqueta}>
          Estado
          <select value={datos.estado} onChange={(e) => cambiar("estado", e.target.value)} className={campo}>
            {cuentaParaEditar && !estados.some((e) => e.clave === datos.estado) && (
              <option value={datos.estado}>{cuentaParaEditar.estadoNombre}</option>
            )}
            {estados.map((e) => <option key={e.clave} value={e.clave}>{e.nombre}</option>)}
          </select>
        </label>
        <div className="flex items-end">
          <button type="submit" disabled={guardando} className="h-11 w-full rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/50 text-white text-sm font-semibold">
            {guardando ? "Guardando..." : cuentaParaEditar ? "Guardar cambios" : "Crear cuenta"}
          </button>
        </div>
      </form>
    </section>
  );
}
