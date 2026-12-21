'use client'
import { useEffect, useState } from "react";
import { crearCuentaParaCollector, actualizarCuenta, fetchEstados } from "@/lib/appdata";
import { CuentaCartera, EstadoCuenta, ESTADO_NUEVA, Perfil } from "@/app/components/types";

interface NuevaCuentaFormProps {
  collectors: Perfil[];
  onCreada: () => void;
  cuentaParaEditar?: CuentaCartera | null;
  onCancelarEdicion?: () => void;
}

export default function NuevaCuentaForm({
  collectors,
  onCreada,
  cuentaParaEditar,
  onCancelarEdicion,
}: NuevaCuentaFormProps) {
  const [cliente, setCliente] = useState("");
  const [telefono, setTelefono] = useState("");
  const [saldoVencido, setSaldoVencido] = useState<number | ''>('');
  const [diasMora, setDiasMora] = useState<number | ''>('');
  const [estado, setEstado] = useState<string>(ESTADO_NUEVA);
  const [estados, setEstados] = useState<EstadoCuenta[]>([]);
  const [ultPago, setUltPago] = useState(new Date().toISOString().split("T")[0]);
  const [collectorId, setCollectorId] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "success" | "error"; texto: string } | null>(null);

  useEffect(() => {
    fetchEstados().then(setEstados);
  }, []);

  useEffect(() => {
    if (cuentaParaEditar) {
      setCliente(cuentaParaEditar.cliente || "");
      setTelefono(cuentaParaEditar.telefono || "");
      setSaldoVencido(cuentaParaEditar.saldoVencido ?? '');
      setDiasMora(cuentaParaEditar.diasMora ?? '');
      setEstado(cuentaParaEditar.estado || ESTADO_NUEVA);
      setUltPago(cuentaParaEditar.ultPago || new Date().toISOString().split("T")[0]);
      setCollectorId(cuentaParaEditar.collectorId || "");
      setMensaje(null);
    } else {
      limpiar();
    }
  }, [cuentaParaEditar]);

  const limpiar = () => {
    setCliente("");
    setTelefono("");
    setSaldoVencido('');
    setDiasMora('');
    setEstado(ESTADO_NUEVA);
    setUltPago(new Date().toISOString().split("T")[0]);
    setCollectorId("");
  };

  const handleCancelar = () => {
    limpiar();
    setMensaje(null);
    if (onCancelarEdicion) {
      onCancelarEdicion();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliente.trim()) {
      setMensaje({ tipo: "error", texto: "Ingresa el nombre del cliente." });
      return;
    }

    setGuardando(true);
    setMensaje(null);

    if (cuentaParaEditar) {
      const { error } = await actualizarCuenta(cuentaParaEditar.id, {
        cliente: cliente.trim(),
        telefono: telefono.trim() || null,
        saldoVencido: Number(saldoVencido) || 0,
        diasMora: Number(diasMora) || 0,
        estado,
        ultPago,
        collectorId: collectorId || null,
      });

      setGuardando(false);

      if (error) {
        setMensaje({ tipo: "error", texto: "No se pudieron guardar los cambios. Intenta de nuevo." });
        return;
      }

      setMensaje({
        tipo: "success",
        texto: "Cuenta actualizada correctamente.",
      });
      onCreada();
    } else {
      const { error } = await crearCuentaParaCollector(collectorId || null, {
        cliente: cliente.trim(),
        telefono: telefono.trim() || null,
        saldoVencido: Number(saldoVencido) || 0,
        diasMora: Number(diasMora) || 0,
        estado,
        ultPago,
      });
      setGuardando(false);

      if (error) {
        setMensaje({ tipo: "error", texto: "No se pudo crear la cuenta. Intenta de nuevo." });
        return;
      }

      setMensaje({
        tipo: "success",
        texto: collectorId
          ? "Cuenta creada y asignada correctamente."
          : "Cuenta creada sin asignar (pendiente de asignación).",
      });
      limpiar();
      onCreada();
    }
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl shadow-sm p-6 flex flex-col gap-4 w-full lg:w-[360px]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-zinc-900">
            {cuentaParaEditar ? "Editar cuenta" : "Nueva cuenta de cartera"}
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            {cuentaParaEditar
              ? "Modifica los datos del cliente seleccionado."
              : "Da de alta a un cliente y asígnalo a un collector o guárdalo sin asignar."}
          </p>
        </div>
        {cuentaParaEditar && (
          <button
            type="button"
            onClick={handleCancelar}
            className="text-xs font-semibold text-nora-blue hover:text-nora-blue-hover bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-md transition-colors"
          >
            + Nueva cuenta
          </button>
        )}
      </div>

      {mensaje && (
        <div
          className={`text-xs font-medium p-3 rounded-lg border ${mensaje.tipo === "success"
            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
            : "bg-red-50 text-red-700 border-red-200"
            }`}
        >
          {mensaje.texto}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Cliente</label>
          <input
            type="text"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            placeholder="Nombre del cliente"
            className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Teléfono (opcional)</label>
          <input
            type="tel"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            placeholder="Ej. +52 55 1234 5678"
            className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Asignar a collector (opcional)</label>
          <select
            value={collectorId}
            onChange={(e) => setCollectorId(e.target.value)}
            className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
          >
            <option value="">Sin asignar (guardar en cartera)</option>
            {collectors.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre || c.email}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-row gap-2">
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Saldo vencido</label>
            <input
              type="number"
              value={saldoVencido}
              onChange={(e) => setSaldoVencido(e.target.value ? Number(e.target.value) : '')}
              placeholder="0"
              className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
            />
          </div>
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Días mora</label>
            <input
              type="number"
              value={diasMora}
              onChange={(e) => setDiasMora(e.target.value ? Number(e.target.value) : '')}
              placeholder="0"
              className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
            />
          </div>
        </div>

        <div className="flex flex-row gap-2">
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Estado</label>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
            >
              {cuentaParaEditar && !estados.some((e) => e.clave === estado) && (
                <option value={estado}>{cuentaParaEditar.estadoNombre}</option>
              )}
              {estados.map((e) => (
                <option key={e.clave} value={e.clave}>{e.nombre}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Último pago</label>
            <input
              type="date"
              value={ultPago}
              onChange={(e) => setUltPago(e.target.value)}
              className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
            />
          </div>
        </div>

        <div className="flex gap-2 mt-2">
          {cuentaParaEditar && (
            <button
              type="button"
              onClick={handleCancelar}
              className="h-11 px-4 rounded-lg border border-nora-line hover:bg-zinc-100 text-zinc-700 font-semibold text-sm transition-colors"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={guardando}
            className="flex-1 h-11 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/60 text-white font-semibold text-sm transition-colors"
          >
            {guardando
              ? "Guardando..."
              : cuentaParaEditar
              ? "Guardar cambios"
              : collectorId
              ? "Crear y asignar cuenta"
              : "Crear cuenta (sin asignar)"}
          </button>
        </div>
      </form>
    </section>
  );
}
