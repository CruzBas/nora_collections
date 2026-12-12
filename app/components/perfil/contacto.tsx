"use client";

import { useState } from "react";
import { CuentaCartera } from "@/app/components/types";
import { Plantilla, rellenarPlantilla } from "@/lib/gestion";
import { formatMonto } from "@/lib/formato";

interface Props {
  cuenta: CuentaCartera;
  clienteNombre: string;
  collectorNombre: string;
  plantillas: Plantilla[];
}

const boton = "inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-nora-line bg-white text-sm font-medium text-zinc-800 hover:border-nora-blue hover:text-nora-blue transition-colors";

// Teléfono y correo del deudor, con botones para llamar, abrir WhatsApp o
// escribir un correo desde una plantilla.
export default function Contacto({ cuenta, clienteNombre, collectorNombre, plantillas }: Props) {
  const [plantilla, setPlantilla] = useState(plantillas[0]?.clave ?? "");
  const digitos = (cuenta.telefono ?? "").replace(/\D/g, "");

  const enlaceCorreo = () => {
    const p = plantillas.find((x) => x.clave === plantilla);
    const valores = {
      deudor: cuenta.cliente,
      saldo: formatMonto(cuenta.saldoVencido, cuenta.moneda),
      cliente: clienteNombre || "nuestro cliente",
      collector: collectorNombre,
    };
    const asunto = p ? rellenarPlantilla(p.asunto, valores) : "";
    const cuerpo = p ? rellenarPlantilla(p.cuerpo, valores) : "";
    return `mailto:${cuenta.correo}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
  };

  return (
    <section className="bg-white border border-nora-line rounded-xl p-4 md:p-5 flex flex-col gap-3" aria-label="Contacto">
      <h2 className="text-sm font-semibold text-zinc-900">Contacto</h2>
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
        <div><dt className="text-xs text-zinc-500">Teléfono</dt><dd className="font-medium text-zinc-900">{cuenta.telefono || "Sin teléfono"}</dd></div>
        <div><dt className="text-xs text-zinc-500">Correo</dt><dd className="font-medium text-zinc-900 break-all">{cuenta.correo || "Sin correo"}</dd></div>
        <div><dt className="text-xs text-zinc-500">Cédula</dt><dd className="font-medium text-zinc-900">{cuenta.cedula || "Sin cédula"}</dd></div>
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        {cuenta.telefono && (
          <>
            <a href={`tel:${cuenta.telefono}`} className={boton}>
              <span className="material-symbols-outlined text-base">call</span>Llamar
            </a>
            <a href={`https://wa.me/${digitos}`} target="_blank" rel="noreferrer" className={boton}>
              <span className="material-symbols-outlined text-base">chat</span>WhatsApp
            </a>
          </>
        )}
        {cuenta.correo && plantillas.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={plantilla}
              onChange={(e) => setPlantilla(e.target.value)}
              aria-label="Plantilla de correo"
              className="h-10 rounded-lg border border-nora-line bg-white px-2 text-sm"
            >
              {plantillas.map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
            </select>
            <a href={enlaceCorreo()} className={boton}>
              <span className="material-symbols-outlined text-base">mail</span>Escribir correo
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
