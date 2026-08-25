'use client'
import { useState } from "react";
import { crearCuentaParaCollector } from "@/lib/appdata";
import { EtapaCobranza, Perfil } from "@/app/components/types";

const etapas: EtapaCobranza[] = ["Pre-legal", "Seguimiento", "Negociación", "Aviso"];

interface NuevaCuentaFormProps {
  collectors: Perfil[];
  onCreada: () => void;
}

export default function NuevaCuentaForm({ collectors, onCreada }: NuevaCuentaFormProps) {
  const [cliente, setCliente] = useState("");
  const [telefono, setTelefono] = useState("");
  const [saldoVencido, setSaldoVencido] = useState<number | ''>('');
  const [diasMora, setDiasMora] = useState<number | ''>('');
  const [etapa, setEtapa] = useState<EtapaCobranza>("Seguimiento");
  const [ultPago, setUltPago] = useState(new Date().toISOString().split("T")[0]);
  const [collectorId, setCollectorId] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "success" | "error"; texto: string } | null>(null);

  const limpiar = () => {
    setCliente("");
    setTelefono("");
    setSaldoVencido('');
    setDiasMora('');
    setEtapa("Seguimiento");
    setUltPago(new Date().toISOString().split("T")[0]);
    setCollectorId("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliente.trim()) {
      setMensaje({ tipo: "error", texto: "Ingresa el nombre del cliente." });
      return;
    }

    setGuardando(true);
    setMensaje(null);
    const { error } = await crearCuentaParaCollector(collectorId || null, {
      cliente: cliente.trim(),
      telefono: telefono.trim() || null,
      saldoVencido: Number(saldoVencido) || 0,
      diasMora: Number(diasMora) || 0,
      etapa,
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
  };

  return (
    <section className="bg-white border border-zinc-200/80 rounded-xl shadow-sm p-6 flex flex-col gap-4 w-full lg:w-[360px]">
      <h3 className="text-base font-bold text-zinc-900">Nueva cuenta de cartera</h3>
      <p className="text-xs text-zinc-500">Da de alta a un cliente y asígnalo a un collector o guárdalo sin asignar.</p>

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
          <label className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">Cliente</label>
          <input
            type="text"
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            placeholder="Nombre del cliente"
            className="w-full h-11 px-3 border border-zinc-200 rounded-lg bg-zinc-50 focus:bg-white focus:border-blue-500 text-sm text-zinc-800 outline-none transition-all"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">Teléfono (opcional)</label>
          <input
            type="tel"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            placeholder="Ej. +52 55 1234 5678"
            className="w-full h-11 px-3 border border-zinc-200 rounded-lg bg-zinc-50 focus:bg-white focus:border-blue-500 text-sm text-zinc-800 outline-none transition-all"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">Asignar a collector (opcional)</label>
          <select
            value={collectorId}
            onChange={(e) => setCollectorId(e.target.value)}
            className="w-full h-11 px-3 border border-zinc-200 rounded-lg bg-zinc-50 focus:bg-white focus:border-blue-500 text-sm text-zinc-800 outline-none transition-all"
          >
            <option value="">Sin asignar (guardar en cartera)</option>
            {collectors.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre || c.email}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-row gap-2">
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">Saldo vencido</label>
            <input
              type="number"
              value={saldoVencido}
              onChange={(e) => setSaldoVencido(e.target.value ? Number(e.target.value) : '')}
              placeholder="0"
              className="w-full h-11 px-3 border border-zinc-200 rounded-lg bg-zinc-50 focus:bg-white focus:border-blue-500 text-sm text-zinc-800 outline-none transition-all"
            />
          </div>
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">Días mora</label>
            <input
              type="number"
              value={diasMora}
              onChange={(e) => setDiasMora(e.target.value ? Number(e.target.value) : '')}
              placeholder="0"
              className="w-full h-11 px-3 border border-zinc-200 rounded-lg bg-zinc-50 focus:bg-white focus:border-blue-500 text-sm text-zinc-800 outline-none transition-all"
            />
          </div>
        </div>

        <div className="flex flex-row gap-2">
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">Etapa</label>
            <select
              value={etapa}
              onChange={(e) => setEtapa(e.target.value as EtapaCobranza)}
              className="w-full h-11 px-3 border border-zinc-200 rounded-lg bg-zinc-50 focus:bg-white focus:border-blue-500 text-sm text-zinc-800 outline-none transition-all"
            >
              {etapas.map((et) => (
                <option key={et} value={et}>{et}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5 flex-1">
            <label className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">Último pago</label>
            <input
              type="date"
              value={ultPago}
              onChange={(e) => setUltPago(e.target.value)}
              className="w-full h-11 px-3 border border-zinc-200 rounded-lg bg-zinc-50 focus:bg-white focus:border-blue-500 text-sm text-zinc-800 outline-none transition-all"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={guardando}
          className="mt-2 w-full h-11 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold text-sm transition-colors"
        >
          {guardando ? "Guardando..." : collectorId ? "Crear y asignar cuenta" : "Crear cuenta (sin asignar)"}
        </button>
      </form>
    </section>
  );
}
