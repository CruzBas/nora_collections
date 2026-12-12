"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { completarTarea, crearTarea, fetchCuentasCartera, fetchTareasPendientes } from "@/lib/appdata";
import { CuentaCartera, Tarea } from "@/app/components/types";
import Tareas from "@/app/components/tareas";
import BarraSuperior from "@/app/components/barra-superior";
import BotonEmpezar from "@/app/components/boton-empezar";
import PanelRecuperacion from "@/app/components/panel-recuperacion";
import PendientesHoy from "@/app/components/pendientes-hoy";
import ResumenCartera from "@/app/components/resumen-cartera";

// Dashboard del collector: lo mismo que el del admin sin comisión, sobre sus
// cuentas asignadas, más sus pendientes de hoy.
export default function Dashboard() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [tareas, setTareas] = useState<Tarea[]>([]);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return router.push("/");
      setUserId(user.id);
      const [c, t] = await Promise.all([fetchCuentasCartera(user.id), fetchTareasPendientes(user.id)]);
      setCuentas(c);
      setTareas(t);
    });
  }, [router]);

  const handleAddTarea = async (nombre: string, descripcion: string) => {
    if (!userId) return;
    const nueva = await crearTarea(userId, nombre, descripcion);
    if (nueva) setTareas((prev) => [...prev, nueva]);
  };

  const handleCompletarTarea = async (id: string) => {
    const { error } = await completarTarea(id);
    if (!error) setTareas((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12 select-none">
      <BarraSuperior pantalla="Dashboard" />

      <main className="p-4 md:p-8 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-zinc-900">Tu día</h1>
          <BotonEmpezar />
        </div>

        {userId && (
          <>
            <PanelRecuperacion esAdmin={false} userId={userId} />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <PendientesHoy userId={userId} cuentas={cuentas} />
              <Tareas tareas={tareas} onAddTarea={handleAddTarea} onCompletarTarea={handleCompletarTarea} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900 mb-3">Tus cuentas asignadas ({cuentas.length})</h2>
              <ResumenCartera cuentas={cuentas} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
