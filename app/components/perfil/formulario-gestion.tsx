"use client";

import { useState } from "react";
import { EstadoCuenta } from "@/app/components/types";
import { CANALES, Canal, registrarGestion } from "@/lib/gestion";

interface Props {
  cuentaId: string;
  estadoActual: string;
  estados: EstadoCuenta[];
  onGuardada: () => void;
}

const campo = "w-full h-10 px-3 border border-nora-line rounded-lg bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none";
const etiqueta = "text-[10px] font-semibold tracking-widest text-zinc-500 uppercase";

// Gestión completa: canal, resultado, nuevo estado, nota y próximo
// seguimiento. Con promesa de pago, pide monto y fecha.
export default function FormularioGestion({ cuentaId, estadoActual, estados, onGuardada }: Props) {
  const [canal, setCanal] = useState<Canal>("llamada");
  const [resultado, setResultado] = useState("");
  const [estado, setEstado] = useState(estadoActual);
  const [nota, setNota] = useState("");
  const [seguimiento, setSeguimiento] = useState("");
  const [hayPromesa, setHayPromesa] = useState(false);
  const [promesaMonto, setPromesaMonto] = useState("");
  const [promesaFecha, setPromesaFecha] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setAviso(null);
    if (hayPromesa && (!(Number(promesaMonto) > 0) || !promesaFecha)) {
      setAviso({ tipo: "error", texto: "La promesa de pago necesita monto y fecha." });
      return;
    }
    setGuardando(true);
    const textoNota = [resultado.trim() && `Resultado: ${resultado.trim()}`, nota.trim()].filter(Boolean).join("\n");
    const { error } = await registrarGestion({
      cuentaId,
      canal,
      estado,
      nota: textoNota || null,
      seguimiento: seguimiento || null,
      promesaMonto: hayPromesa ? Number(promesaMonto) : null,
      promesaFecha: hayPromesa ? promesaFecha : null,
    });
    setGuardando(false);
    if (error) {
      setAviso({ tipo: "error", texto: `No se guardó la gestión: ${error.message}` });
      return;
    }
    setAviso({ tipo: "ok", texto: "Gestión guardada." });
    setResultado("");
    setNota("");
    setSeguimiento("");
    setHayPromesa(false);
    setPromesaMonto("");
    setPromesaFecha("");
    onGuardada();
  };

  return (
    <form onSubmit={guardar} className="bg-white border border-nora-line rounded-xl p-4 md:p-5 flex flex-col gap-3" aria-label="Registrar gestión">
      <h2 className="text-sm font-semibold text-zinc-900">Registrar gestión</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className={etiqueta}>Canal</span>
          <select value={canal} onChange={(e) => setCanal(e.target.value as Canal)} className={campo}>
            {CANALES.map((c) => <option key={c.valor} value={c.valor}>{c.etiqueta}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={etiqueta}>Nuevo estado</span>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className={campo}>
            {!estados.some((s) => s.clave === estado) && <option value={estado}>{estado}</option>}
            {estados.map((s) => <option key={s.clave} value={s.clave}>{s.nombre}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className={etiqueta}>Resultado</span>
          <input value={resultado} onChange={(e) => setResultado(e.target.value)} placeholder="Qué pasó en la gestión" className={campo} />
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className={etiqueta}>Nota</span>
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} className={`${campo} h-auto py-2`} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={etiqueta}>Próximo seguimiento</span>
          <input type="date" value={seguimiento} onChange={(e) => setSeguimiento(e.target.value)} className={campo} />
        </label>
        <label className="flex items-center gap-2 text-sm text-zinc-700 self-end h-10">
          <input type="checkbox" checked={hayPromesa} onChange={(e) => setHayPromesa(e.target.checked)} className="h-4 w-4 accent-nora-blue" />
          Hay promesa de pago
        </label>
        {hayPromesa && (
          <>
            <label className="flex flex-col gap-1.5">
              <span className={etiqueta}>Monto prometido</span>
              <input type="number" min="0" step="0.01" value={promesaMonto} onChange={(e) => setPromesaMonto(e.target.value)} required className={campo} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={etiqueta}>Fecha de la promesa</span>
              <input type="date" value={promesaFecha} onChange={(e) => setPromesaFecha(e.target.value)} required className={campo} />
            </label>
          </>
        )}
      </div>
      {aviso && (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
          {aviso.texto}
        </p>
      )}
      <button type="submit" disabled={guardando} className="self-end h-10 px-5 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/60 text-white text-sm font-semibold">
        {guardando ? "Guardando..." : "Guardar gestión"}
      </button>
    </form>
  );
}
