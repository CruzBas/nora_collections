"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

// Cierra la sesión tras 30 minutos sin actividad. La última actividad se
// comparte entre pestañas (localStorage) para no cerrar una pestaña inactiva
// mientras se trabaja en otra.
const MINUTOS_INACTIVIDAD = 30;
const CLAVE = "nora_ultima_actividad";

export default function SesionInactividad() {
  useEffect(() => {
    let ultimaEscritura = 0;
    const registrar = () => {
      const ahora = Date.now();
      if (ahora - ultimaEscritura > 15_000) {
        ultimaEscritura = ahora;
        localStorage.setItem(CLAVE, String(ahora));
      }
    };
    registrar();

    const eventos = ["mousemove", "keydown", "click", "scroll", "touchstart"] as const;
    eventos.forEach((e) => window.addEventListener(e, registrar, { passive: true }));

    const revisar = window.setInterval(async () => {
      const ultima = Number(localStorage.getItem(CLAVE) || Date.now());
      if (Date.now() - ultima > MINUTOS_INACTIVIDAD * 60_000) {
        window.clearInterval(revisar);
        await supabase.auth.signOut({ scope: "local" });
        window.location.href = "/?motivo=inactividad";
      }
    }, 60_000);

    return () => {
      eventos.forEach((e) => window.removeEventListener(e, registrar));
      window.clearInterval(revisar);
    };
  }, []);

  return null;
}
