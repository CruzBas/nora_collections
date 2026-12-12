"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CuentaCartera } from "@/app/components/types";
import { fetchColaDelDia, fetchPromesasPendientes } from "@/lib/gestion";
import { cuotaPendiente, fetchAcuerdos } from "@/lib/acuerdos";
import { hoyCR } from "@/lib/formato";

interface Conteos {
  cola: number;
  seguimientos: number;
  promesas: number;
  cuotas: number;
}

// Pendientes de hoy del collector: su cola, y lo vencido o de hoy en sus cuentas.
export default function PendientesHoy({ userId, cuentas }: { userId: string; cuentas: CuentaCartera[] }) {
  const [conteos, setConteos] = useState<Conteos | null>(null);

  useEffect(() => {
    const hoy = hoyCR();
    Promise.all([fetchColaDelDia(), fetchPromesasPendientes(), fetchAcuerdos(["vigente"])]).then(([cola, promesas, acuerdos]) =>
      setConteos({
        cola: cola.length,
        seguimientos: cuentas.filter((c) => c.proximoSeguimiento && c.proximoSeguimiento <= hoy).length,
        promesas: promesas.filter((p) => p.collectorId === userId && p.fecha <= hoy).length,
        cuotas: acuerdos
          .filter((a) => a.collectorId === userId)
          .reduce((t, a) => t + a.plan.filter((c) => cuotaPendiente(c) > 0 && c.fecha <= hoy).length, 0),
      })
    );
  }, [userId, cuentas]);

  const items: { etiqueta: string; valor: number | undefined; detalle: string }[] = [
    { etiqueta: "Cola del día", valor: conteos?.cola, detalle: "cuentas por gestionar" },
    { etiqueta: "Seguimientos", valor: conteos?.seguimientos, detalle: "vencidos o para hoy" },
    { etiqueta: "Promesas", valor: conteos?.promesas, detalle: "vencidas o para hoy" },
    { etiqueta: "Cuotas", valor: conteos?.cuotas, detalle: "vencidas o para hoy" },
  ];

  return (
    <section className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900">Tus pendientes de hoy</h2>
        <Link href="/dashboard-recolectores/agenda" className="text-sm font-semibold text-nora-blue hover:underline">Ver agenda</Link>
      </div>
      <ul className="grid grid-cols-2 gap-3">
        {items.map((i) => (
          <li key={i.etiqueta} className="bg-nora-bg border border-nora-line rounded-xl p-4">
            <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">{i.etiqueta}</span>
            <p className="text-2xl font-semibold text-zinc-900">{i.valor ?? "…"}</p>
            <p className="text-xs text-zinc-500">{i.detalle}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
