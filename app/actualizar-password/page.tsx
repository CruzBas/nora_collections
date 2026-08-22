"use client"

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

// A esta pantalla llega el usuario al hacer clic en el link del correo de
// "restablecer contraseña" que se le manda cuando un admin lo registra (ver
// app/api/admin/usuarios/route.ts). El link trae una sesión temporal de
// recuperación; aquí define su contraseña real y de ahí entra a la app
// normalmente con sus credenciales.
export default function ActualizarPassword() {
  const router = useRouter();
  const [sesionLista, setSesionLista] = useState(false);
  const [verificando, setVerificando] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmarPassword, setConfirmarPassword] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState(false);

  useEffect(() => {
    // El cliente de Supabase procesa el token del enlace automáticamente
    // (detectSessionInUrl) y dispara este evento cuando la sesión ya existe.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) {
        setSesionLista(true);
        setVerificando(false);
      }
    });

    // Por si el evento ya había disparado antes de montar el listener
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setSesionLista(true);
      setVerificando(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (password !== confirmarPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setGuardando(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setGuardando(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    // Cierra la sesión temporal de recuperación: que entre con sus
    // credenciales nuevas desde el login, como pidió el flujo.
    await supabase.auth.signOut();
    setExito(true);
    setTimeout(() => router.push("/?password_actualizada=1"), 1500);
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center font-sans bg-slate-50 p-4 md:p-8 relative">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808008_1px,transparent_1px),linear-gradient(to_bottom,#80808008_1px,transparent_1px)] bg-[size:14px_24px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-[440px] bg-white border border-zinc-200/80 shadow-xl shadow-zinc-200/30 rounded-xl overflow-hidden flex flex-col">
        <div className="h-[3px] w-full bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-500" />

        <div className="p-8 md:p-10 flex flex-col flex-1">
          <div className="mb-8">
            <h1 className="text-xl font-bold tracking-tight text-zinc-900">Definir contraseña</h1>
            <p className="text-xs text-zinc-500 mt-1.5 font-medium tracking-normal">
              Elige la contraseña con la que vas a entrar a partir de ahora.
            </p>
          </div>

          {verificando ? (
            <p className="text-sm text-zinc-400">Verificando enlace...</p>
          ) : !sesionLista ? (
            <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-4">
              Este enlace no es válido o ya expiró. Pide a tu administrador que te reenvíe la invitación.
            </div>
          ) : exito ? (
            <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-4">
              Contraseña actualizada. Ya puedes iniciar sesión con tus nuevas credenciales...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1">
              {error && (
                <p className="text-xs text-red-500 font-medium bg-red-50 p-2 rounded border border-red-200">
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="password" className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">
                  Nueva contraseña
                </label>
                <div className="flex items-center gap-3 border-b border-zinc-200 focus-within:border-blue-500 transition-colors py-2">
                  <span className="material-symbols-outlined">lock</span>
                  <input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={guardando}
                    className="flex-1 bg-transparent border-0 p-0 text-sm text-zinc-800 placeholder-zinc-350 focus:outline-none focus:ring-0 tracking-wider"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirmar" className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">
                  Confirmar contraseña
                </label>
                <div className="flex items-center gap-3 border-b border-zinc-200 focus-within:border-blue-500 transition-colors py-2">
                  <span className="material-symbols-outlined">lock</span>
                  <input
                    id="confirmar"
                    type="password"
                    placeholder="••••••••"
                    value={confirmarPassword}
                    onChange={(e) => setConfirmarPassword(e.target.value)}
                    required
                    disabled={guardando}
                    className="flex-1 bg-transparent border-0 p-0 text-sm text-zinc-800 placeholder-zinc-350 focus:outline-none focus:ring-0 tracking-wider"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={guardando}
                className="mt-4 w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold text-xs tracking-widest uppercase py-3.5 px-4 rounded transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-blue-600/10"
              >
                <span>{guardando ? "Guardando..." : "Guardar contraseña"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
