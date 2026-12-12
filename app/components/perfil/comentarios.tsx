"use client";

import { useState } from "react";
import { Actividad, crearComentario, eliminarActividad } from "@/lib/gestion";
import { formatFechaHora } from "@/lib/formato";

interface Props {
  cuentaId: string;
  comentarios: Actividad[];
  nombreUsuario: (id: string | null) => string;
  esAdmin: boolean;
  onCambio: () => void;
}

// Comentarios: el más reciente primero, con autor, fecha y hora. No se
// editan; un admin puede eliminarlos (queda registro en la auditoría).
export default function Comentarios({ cuentaId, comentarios, nombreUsuario, esAdmin, onCambio }: Props) {
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    setGuardando(true);
    setError(null);
    const { error: err } = await crearComentario(cuentaId, texto);
    setGuardando(false);
    if (err) {
      setError(`No se guardó el comentario: ${err.message}`);
      return;
    }
    setTexto("");
    onCambio();
  };

  const eliminar = async (c: Actividad) => {
    if (!window.confirm("¿Eliminar este comentario? Quedará registro en la auditoría.")) return;
    const { error: err } = await eliminarActividad(c.id);
    if (err) setError(`No se pudo eliminar: ${err.message}`);
    onCambio();
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-4 md:p-5 flex flex-col gap-3" aria-label="Comentarios">
      <h2 className="text-sm font-semibold text-zinc-900">Comentarios</h2>
      <form onSubmit={guardar} className="flex flex-col gap-2">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={2}
          placeholder="Escribe un comentario"
          aria-label="Nuevo comentario"
          className="w-full px-3 py-2 border border-nora-line rounded-lg text-sm outline-none focus:border-nora-blue"
        />
        <button
          type="submit"
          disabled={guardando || !texto.trim()}
          className="self-end h-9 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/60 text-white text-sm font-semibold"
        >
          {guardando ? "Guardando..." : "Comentar"}
        </button>
      </form>
      {error && <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{error}</p>}
      {comentarios.length === 0 ? (
        <p className="text-sm text-zinc-500">Sin comentarios.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-100">
          {comentarios.map((c) => (
            <li key={c.id} className="py-2.5 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                <span><span className="font-semibold text-zinc-800">{nombreUsuario(c.autor)}</span> · {formatFechaHora(c.fecha)}</span>
                {esAdmin && (
                  <button type="button" onClick={() => eliminar(c)} className="text-rose-600 hover:underline">Eliminar</button>
                )}
              </div>
              <p className="text-sm text-zinc-800 whitespace-pre-wrap">{c.texto}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
