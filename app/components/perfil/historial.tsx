"use client";

import { HistorialPago } from "@/app/components/types";
import { Actividad, CambioEstado, CANALES } from "@/lib/gestion";
import { formatFecha, formatFechaHora, formatMonto } from "@/lib/formato";

interface Props {
  actividades: Actividad[];
  cambiosEstado: CambioEstado[];
  pagos: HistorialPago[];
  moneda?: string;
  nombreEstado: (clave: string | null) => string;
  nombreUsuario: (id: string | null) => string;
}

type Evento = { id: string; fecha: string; icono: string; titulo: string; detalle?: string | null; autor: string };

const canal = (c: string | null) => CANALES.find((x) => x.valor === c)?.etiqueta ?? c ?? "";

// Línea de tiempo: llamadas, correos, comentarios, gestiones, cambios de
// estado y pagos, del más reciente al más antiguo.
export default function Historial({ actividades, cambiosEstado, pagos, moneda, nombreEstado, nombreUsuario }: Props) {
  const eventos: Evento[] = [
    ...actividades.map((a): Evento => {
      const origen = a.origen === "manual" ? "" : ` (${a.origen === "outlook" ? "Outlook" : "Ring"})`;
      const titulo =
        a.tipo === "comentario" ? "Comentario"
        : a.tipo === "gestion" ? `Gestión por ${canal(a.canal)}${a.resultado ? ` · ${a.resultado.replace(/_/g, " ")}` : ""}`
        : a.tipo === "correo" ? `Correo${origen}`
        : `Llamada${origen}`;
      const seguimiento = a.tipo === "gestion" ? (a.seguimientoNuevo ? `Seguimiento: ${formatFecha(a.seguimientoNuevo)}` : "Sin seguimiento") : null;
      const segundos = typeof a.datos?.duracion_segundos === "number" ? a.datos.duracion_segundos : null;
      const duracion = segundos !== null ? `Duración: ${Math.floor(segundos / 60)} min ${segundos % 60} s` : null;
      return {
        id: `a-${a.id}`,
        fecha: a.fecha,
        icono: a.tipo === "comentario" ? "chat_bubble" : a.tipo === "correo" ? "mail" : a.tipo === "llamada" ? "call" : "task_alt",
        titulo,
        detalle: [a.texto, seguimiento, duracion].filter(Boolean).join(" · "),
        autor: nombreUsuario(a.autor),
      };
    }),
    ...cambiosEstado.map((c): Evento => ({
      id: `e-${c.id}`,
      fecha: c.cambiadoEn,
      icono: "swap_horiz",
      titulo: `Estado: ${nombreEstado(c.estadoAnterior)} → ${nombreEstado(c.estadoNuevo)}`,
      autor: c.cambiadoPor ? nombreUsuario(c.cambiadoPor) : "Sistema",
    })),
    ...pagos.map((p): Evento => ({
      id: `p-${p.id}`,
      fecha: p.createdAt,
      icono: "payments",
      titulo: `Pago de ${formatMonto(p.monto, p.moneda ?? moneda)}${p.anulado ? " (anulado)" : ""}`,
      detalle: `Fecha de pago: ${formatFecha(p.fechaPago)}${p.anulado && p.motivoAnulacion ? ` · Motivo: ${p.motivoAnulacion}` : ""}`,
      autor: nombreUsuario(p.userId),
    })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));

  return (
    <section className="bg-white border border-nora-line rounded-xl p-4 md:p-5 flex flex-col gap-3" aria-label="Historial">
      <h2 className="text-sm font-semibold text-zinc-900">Historial completo</h2>
      {eventos.length === 0 ? (
        <p className="text-sm text-zinc-500">Todavía no hay actividad en esta cuenta.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {eventos.map((e) => (
            <li key={e.id} className="flex gap-3">
              <span className="material-symbols-outlined text-base text-nora-blue mt-0.5" aria-hidden>{e.icono}</span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-900">{e.titulo}</p>
                {e.detalle && <p className="text-xs text-zinc-600 whitespace-pre-wrap">{e.detalle}</p>}
                <p className="text-[11px] text-zinc-400">{e.autor} · {formatFechaHora(e.fecha)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
