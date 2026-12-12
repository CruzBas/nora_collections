"use client";

import { useRef, useState } from "react";
import { Documento, subirDocumento } from "@/lib/gestion";
import { abrirArchivo } from "@/lib/appdata";
import { formatFechaHora } from "@/lib/formato";

interface Props {
  cuentaId: string;
  documentos: Documento[];
  nombreUsuario: (id: string | null) => string;
  onCambio: () => void;
}

// Documentos de la cuenta (PDF, JPG o PNG). Son privados: se abren con un
// enlace firmado que solo funciona con sesión iniciada.
export default function Documentos({ cuentaId, documentos, nombreUsuario, onCambio }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const subir = async (file: File | undefined) => {
    if (!file) return;
    setSubiendo(true);
    setAviso(null);
    const { error } = await subirDocumento(cuentaId, file);
    setSubiendo(false);
    if (input.current) input.current.value = "";
    if (error) {
      setAviso({ tipo: "error", texto: `No se subió: ${error.message}` });
      return;
    }
    setAviso({ tipo: "ok", texto: `«${file.name}» subido.` });
    onCambio();
  };

  const abrir = async (d: Documento) => {
    const { error } = await abrirArchivo("documentos", d.ruta);
    if (error) setAviso({ tipo: "error", texto: `No se pudo abrir: ${error.message}` });
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-4 md:p-5 flex flex-col gap-3" aria-label="Documentos">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-zinc-900">Documentos</h2>
        <label className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-nora-line text-sm font-medium cursor-pointer hover:border-nora-blue hover:text-nora-blue ${subiendo ? "opacity-50 pointer-events-none" : ""}`}>
          <span className="material-symbols-outlined text-base">upload</span>
          {subiendo ? "Subiendo..." : "Subir"}
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="sr-only"
            onChange={(e) => subir(e.target.files?.[0])}
          />
        </label>
      </div>
      {aviso && (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className={`text-xs p-2 rounded-lg border ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
          {aviso.texto}
        </p>
      )}
      {documentos.length === 0 ? (
        <p className="text-sm text-zinc-500">Sin documentos.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-100">
          {documentos.map((d) => (
            <li key={d.id} className="py-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <button type="button" onClick={() => abrir(d)} className="text-sm font-medium text-nora-blue hover:underline truncate block max-w-full text-left">
                  {d.nombre}
                </button>
                <p className="text-xs text-zinc-500">{nombreUsuario(d.subidoPor)} · {formatFechaHora(d.createdAt)}</p>
              </div>
              <span className="text-[10px] font-semibold text-zinc-400 uppercase">{d.tipoMime.split("/")[1]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
