'use client'

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { fetchMiPerfil } from "@/lib/appdata";
import { Rol } from "@/app/components/types";
import { rutaInicio } from "@/lib/rutas";

interface RouteGuardProps {
  rolRequerido: Rol;
  children: React.ReactNode;
}

/**
 * Verifica sesión + rol antes de mostrar el contenido de una sección.
 * Si no hay sesión, manda a login. Si la sesión existe pero el rol no
 * coincide, manda al dashboard que sí le corresponde a ese usuario.
 */
export default function RouteGuard({ rolRequerido, children }: RouteGuardProps) {
  const router = useRouter();
  const [autorizado, setAutorizado] = useState(false);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let cancelado = false;

    const verificar = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/");
        return;
      }

      const perfil = await fetchMiPerfil();
      if (cancelado) return;

      // Usuario desactivado (o sin perfil): se cierra su sesión.
      if (!perfil || !perfil.activo) {
        await supabase.auth.signOut({ scope: "local" });
        router.replace("/?motivo=desactivado");
        return;
      }

      if (perfil.rol !== rolRequerido) {
        router.replace(rutaInicio(perfil.rol));
        return;
      }

      setAutorizado(true);
      setCargando(false);
    };

    verificar();
    return () => { cancelado = true; };
  }, [router, rolRequerido]);

  if (cargando) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-nora-bg text-sm font-medium text-zinc-400">
        Verificando acceso...
      </div>
    );
  }

  if (!autorizado) return null;

  return <>{children}</>;
}
