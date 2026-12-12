"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Rol } from "@/app/components/types";
// Definición de la interfaz para cada elemento de la lista de navegación
interface EnlaceItem {
    nombre: string;
    href: string;
    icono: string;
}
// Enlaces principales por rol: los collectors gestionan su propia cartera,
// los admins gestionan collectors, cartera global y reportes.
const enlacesPorRol: Record<Rol, EnlaceItem[]> = {
    collector: [
        { nombre: "Dashboard", href: "/dashboard-recolectores", icono: "dashboard" },
        { nombre: "Cartera", href: "/dashboard-recolectores/cartera", icono: "wallet" },
        { nombre: "Acuerdos", href: "/dashboard-recolectores/acuerdos", icono: "business_center" },
    ],
    admin: [
        { nombre: "Resumen", href: "/dashboard-admin", icono: "dashboard" },
        { nombre: "Cartera", href: "/dashboard-admin/cartera", icono: "wallet" },
        { nombre: "Collectors", href: "/dashboard-admin/collectors", icono: "groups" },
    ],
};
export default function NavLinks({ rol = "collector" }: { rol?: Rol }) {
    const rutaActiva = usePathname();
    const router = useRouter();
    const enlacesPrincipales = enlacesPorRol[rol];

    const handleCerrarSesion = async () => {
        await supabase.auth.signOut();
        router.push("/");
    };

    return (
        <div className="flex flex-col h-full bg-white border-r border-zinc-200 w-[260px] p-6 justify-between select-none">
            {/* Contenedor Superior: Título / Logotipo del CRM */}
            <div className="flex flex-col gap-1 mb-8">
                <h1 className="text-xl font-bold text-blue-900 tracking-tight">Collections CRM</h1>
                <p className="text-xs text-zinc-500 font-medium tracking-wide">
                    {rol === "admin" ? "Panel de Administrador" : "System Admin"}
                </p>
            </div>
            {/* Navegación Media: Lista de enlaces principales */}
            <nav className="flex flex-col gap-1.5 flex-1">
                {enlacesPrincipales.map((enlace) => {
                    const esActivo = rutaActiva === enlace.href;
                    return (
                        <Link
                            key={enlace.href}
                            href={enlace.href}
                            className={`group flex items-center justify-between py-3 px-4 rounded-lg transition-all relative  ${esActivo
                                ? "bg-zinc-100 text-blue-600 font-semibold shadow-sm"
                                : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 font-medium"
                                }`}
                        >
                            <div className="flex items-center gap-3">
                                <span className="material-symbols-outlined">{enlace.icono}</span>
                                <span className="text-sm">{enlace.nombre}</span>
                            </div>
                            {/* Barra vertical azul indicadora de página activa a la derecha del enlace */}
                            {esActivo && (
                                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-[3px] h-3/5 bg-blue-600 rounded-l" />
                            )}
                        </Link>
                    );
                })}
            </nav>
            {/* Contenedor Inferior: Acción de Crear y enlaces secundarios */}
            <div className="flex flex-col gap-6 pt-6 border-t border-zinc-200">

                {/* Cerrar sesión: cierra la sesión de Supabase antes de salir */}
                <div className="flex flex-col gap-1">
                    <button
                        onClick={handleCerrarSesion}
                        className="group flex items-center gap-3 py-3 px-4 rounded-lg transition-all text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 font-medium cursor-pointer"
                    >
                        <span className="text-sm">Cerrar Sesión</span>
                        <span className="material-symbols-outlined">logout</span>
                    </button>
                </div>
            </div>
        </div>
    );
}