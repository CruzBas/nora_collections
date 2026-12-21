'use client'
import { useState } from "react";
import { registrarUsuario } from "@/lib/appdata";
import { Rol } from "@/app/components/types";

interface ModalRegistrarUsuarioProps {
  onClose: () => void;
  onRegistrado: () => void;
}

export default function ModalRegistrarUsuario({ onClose, onRegistrado }: ModalRegistrarUsuarioProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rol, setRol] = useState<Rol>("collector");
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "success" | "error"; texto: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setMensaje({ tipo: "error", texto: "Ingresa un correo válido y una contraseña de al menos 6 caracteres." });
      return;
    }

    setGuardando(true);
    setMensaje(null);
    const { error, aviso } = await registrarUsuario({ email: email.trim(), password, rol });
    setGuardando(false);

    if (error) {
      setMensaje({ tipo: "error", texto: error });
      return;
    }

    setMensaje({
      tipo: aviso ? "error" : "success",
      texto: aviso || "Usuario registrado. Le llegará un correo para que defina su propia contraseña.",
    });
    onRegistrado();
    if (!aviso) setTimeout(onClose, 1400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-zinc-950/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-md bg-white border border-nora-line shadow-2xl rounded-2xl overflow-hidden p-8 z-10">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-zinc-900">Registrar usuario</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-600 transition-colors" aria-label="Cerrar">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {mensaje && (
          <div
            className={`text-xs font-medium p-3 rounded-lg border mb-4 ${mensaje.tipo === "success"
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-red-50 text-red-700 border-red-200"
              }`}
          >
            {mensaje.texto}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Correo electrónico</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@empresa.com"
              required
              disabled={guardando}
              className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Contraseña temporal</label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              required
              disabled={guardando}
              className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
            />
            <p className="text-[10px] text-zinc-400">
              Es solo para crear la cuenta: al usuario le llega un correo para que defina la suya antes de entrar.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">Rol</label>
            <select
              value={rol}
              onChange={(e) => setRol(e.target.value as Rol)}
              disabled={guardando}
              className="w-full h-11 px-3 border border-nora-line rounded-lg bg-zinc-50 focus:bg-white focus:border-nora-blue text-sm text-zinc-800 outline-none transition-all"
            >
              <option value="collector">Collector</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={guardando}
            className="mt-2 w-full h-11 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/60 text-white font-semibold text-sm transition-colors"
          >
            {guardando ? "Registrando..." : "Registrar usuario"}
          </button>
        </form>
      </div>
    </div>
  );
}
