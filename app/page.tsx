"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { fetchMiPerfil } from "@/lib/appdata";
import { rutaInicio } from "@/lib/rutas";

// El registro público está deshabilitado: las cuentas solo las crea un
// admin desde /dashboard-admin/collectors. Esta pantalla es solo login.
export default function Home() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [avisoPasswordActualizada, setAvisoPasswordActualizada] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    const motivo = new URLSearchParams(window.location.search).get("motivo");
    if (motivo === "inactividad") setAviso("Tu sesión se cerró por inactividad. Vuelve a iniciar sesión.");
    if (motivo === "desactivado") setErrorMsg("Tu usuario está desactivado. Pide a un administrador que lo active.");
    if (motivo) window.history.replaceState(null, "", "/");

    // Viene de /actualizar-password justo después de definir su contraseña
    if (new URLSearchParams(window.location.search).get("password_actualizada") === "1") {
      setAvisoPasswordActualizada(true);
      window.history.replaceState(null, "", "/");
      return;
    }

    // Red de seguridad: si el link de recuperación cae aquí en vez de en
    // /actualizar-password (p. ej. porque esa URL no está en la lista de
    // Redirect URLs del proyecto de Supabase), lo mandamos para allá sin
    // perder el token que trae en el hash.
    if (window.location.hash.includes("type=recovery")) {
      window.location.replace("/actualizar-password" + window.location.hash);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setErrorMsg(
        /banned/i.test(error.message)
          ? "Tu usuario está desactivado. Pide a un administrador que lo active."
          : "Error de autenticación: Verifica tus credenciales."
      );
      return;
    }

    const perfil = await fetchMiPerfil();
    router.push(rutaInicio(perfil?.rol));
  };

  // Envía el correo para definir una contraseña nueva.
  const handleOlvidePassword = async () => {
    setErrorMsg("");
    setAviso("");
    if (!email.trim()) {
      setErrorMsg("Escribe tu correo y vuelve a tocar «¿Olvidaste tu contraseña?».");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/actualizar-password`,
    });
    if (error) {
      setErrorMsg("No se pudo enviar el correo. Intenta de nuevo en unos minutos.");
      return;
    }
    setAviso("Si el correo está registrado, te llegará un enlace para definir una contraseña nueva.");
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center font-sans bg-nora-bg p-4 md:p-8 relative">
      {/* Patrón de cuadrícula de fondo dinámico */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808008_1px,transparent_1px),linear-gradient(to_bottom,#80808008_1px,transparent_1px)] bg-[size:14px_24px] pointer-events-none" />

      {/* Tarjeta contenedora principal */}
      <div className="relative z-10 w-full max-w-[440px] bg-white border border-nora-line shadow-xl shadow-zinc-200/30 rounded-xl overflow-hidden flex flex-col">
        {/* Barra de gradiente de acento superior */}
        <div className="h-[3px] w-full bg-gradient-to-r from-nora-blue via-nora-sky to-nora-blue" />

        <div className="p-8 md:p-10 flex flex-col flex-1">
          {/* Encabezado */}
          <div className="mb-8">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Portal de Acceso</h1>
            <p className="text-xs text-zinc-500 mt-1.5 font-medium tracking-normal">
              Inicie sesión para gestionar su ecosistema operativo.
            </p>
            {avisoPasswordActualizada && (
              <p className="text-xs text-emerald-700 mt-3 font-medium tracking-normal bg-emerald-50 p-2 rounded border border-emerald-200">
                Contraseña actualizada. Ya puedes iniciar sesión con tus nuevas credenciales.
              </p>
            )}
            {aviso && (
              <p role="status" className="text-xs text-nora-blue mt-3 font-medium tracking-normal bg-blue-50 p-2 rounded border border-blue-200">
                {aviso}
              </p>
            )}
            {errorMsg && (
              <p role="alert" className="text-xs text-red-500 mt-3 font-medium tracking-normal bg-red-50 p-2 rounded border border-red-200">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Formulario */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1">
            {/* Campo de Correo Electrónico Comercial */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
                Correo Electrónico Comercial
              </label>
              <div className="flex items-center gap-3 border-b border-nora-line focus-within:border-nora-blue transition-colors py-2">
                <span className="text-sm font-semibold text-zinc-400 select-none">@</span>
                <input
                  id="email"
                  type="email"
                  placeholder="nombre@empresa.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="flex-1 bg-transparent border-0 p-0 text-sm text-zinc-800 placeholder-zinc-350 focus:outline-none focus:ring-0"
                />
              </div>
            </div>

            {/* Campo de Clave de Seguridad */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="security-key" className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
                Clave de Seguridad
              </label>
              <div className="flex items-center gap-3 border-b border-nora-line focus-within:border-nora-blue transition-colors py-2">
                {/* Icono SVG de candado */}
                <span className="material-symbols-outlined">lock</span>
                <input
                  id="security-key"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="flex-1 bg-transparent border-0 p-0 text-sm text-zinc-800 placeholder-zinc-350 focus:outline-none focus:ring-0 tracking-wider"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-zinc-400 hover:text-zinc-600 transition-colors focus:outline-none"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    /* SVG de ojo cerrado */
                    <span className="material-symbols-outlined">visibility_off</span>
                  ) : (
                    /* SVG de ojo abierto */
                    <span className="material-symbols-outlined">visibility</span>

                  )}
                </button>
              </div>
            </div>

            {/* Botón de envío */}
            <button
              type="submit"
              className="mt-4 w-full bg-nora-blue hover:bg-nora-blue-hover text-white font-semibold text-xs tracking-widest uppercase py-3.5 px-4 rounded transition-all duration-200 transform hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-nora-blue/10 focus:outline-none focus:ring-2 focus:ring-nora-blue/50"
            >
              <span>Autenticar Sistema</span>
              <span className="material-symbols-outlined">login</span>
            </button>
            <button
              type="button"
              onClick={handleOlvidePassword}
              className="self-center text-xs font-medium text-nora-blue hover:text-nora-blue-hover hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        </div>

        {/* Información/enlaces del pie de página */}
        <div className="px-8 pb-8 pt-2 flex justify-center gap-4 text-[9px] font-semibold tracking-widest text-zinc-400 uppercase select-none border-t border-zinc-100/50">
          <a href="#" className="hover:text-zinc-600 transition-colors">
            Protocolo de Privacidad
          </a>
          <span className="text-zinc-300">|</span>
          <a href="#" className="hover:text-zinc-600 transition-colors">
            Operaciones Seguras
          </a>
        </div>
      </div>
    </div>
  );
}
