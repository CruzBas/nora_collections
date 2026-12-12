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
        { nombre: "Completar datos", href: "/dashboard-recolectores/completar-datos", icono: "edit_note" },
        { nombre: "Agenda", href: "/dashboard-recolectores/agenda", icono: "event" },
        { nombre: "Pagos", href: "/dashboard-recolectores/pagos", icono: "payments" },
        { nombre: "Reportes", href: "/dashboard-recolectores/reportes", icono: "bar_chart" },
        { nombre: "Sin asignar", href: "/dashboard-recolectores/sin-asignar", icono: "inbox" },
    ],
    admin: [
        { nombre: "Resumen", href: "/dashboard-admin", icono: "dashboard" },
        { nombre: "Cartera", href: "/dashboard-admin/cartera", icono: "wallet" },
        { nombre: "Completar datos", href: "/dashboard-admin/completar-datos", icono: "edit_note" },
        { nombre: "Agenda", href: "/dashboard-admin/agenda", icono: "event" },
        { nombre: "Pagos", href: "/dashboard-admin/pagos", icono: "payments" },
        { nombre: "Reportes", href: "/dashboard-admin/reportes", icono: "bar_chart" },
        { nombre: "Sin asignar", href: "/dashboard-admin/sin-asignar", icono: "inbox" },
        { nombre: "Clientes", href: "/dashboard-admin/clientes", icono: "apartment" },
        { nombre: "Collectors", href: "/dashboard-admin/collectors", icono: "groups" },
        { nombre: "Estados", href: "/dashboard-admin/estados", icono: "label" },
        { nombre: "Auditoría", href: "/dashboard-admin/auditoria", icono: "history" },
        { nombre: "Configuración", href: "/dashboard-admin/configuracion", icono: "settings" },
    ],
    cliente: [
        { nombre: "Resumen", href: "/portal", icono: "dashboard" },
    ],
};
export default function NavLinks({ rol = "collector", onNavegar }: { rol?: Rol; onNavegar?: () => void }) {
    const rutaActiva = usePathname();
    const router = useRouter();
    const enlacesPrincipales = enlacesPorRol[rol];

    const handleCerrarSesion = async () => {
        await supabase.auth.signOut({ scope: "local" });
        router.push("/");
    };

    return (
        <div className="flex flex-col h-full bg-nora-navy w-[260px] p-6 justify-between select-none">
            {/* Contenedor Superior: Título / Logotipo del CRM */}
            <div className="flex flex-col gap-1 mb-8">
                <h1 className="text-xl font-semibold text-white tracking-tight">NÖRA Collections</h1>
                <p className="text-xs text-nora-sky font-medium tracking-wide">
                    {rol === "admin" ? "Panel de administrador" : rol === "cliente" ? "Portal del cliente" : "Panel de collector"}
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
                            onClick={onNavegar}
                            className={`group flex items-center justify-between py-3 px-4 rounded-lg transition-all relative  ${esActivo
                                ? "bg-nora-surface text-nora-sky font-semibold"
                                : "text-zinc-300 hover:bg-white/5 hover:text-white font-medium"
                                }`}
                        >
                            <div className="flex items-center gap-3">
                                <span className="material-symbols-outlined">{enlace.icono}</span>
                                <span className="text-sm">{enlace.nombre}</span>
                            </div>
                            {/* Barra vertical azul indicadora de página activa a la derecha del enlace */}
                            {esActivo && (
                                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-[3px] h-3/5 bg-nora-sky rounded-l" />
                            )}
                        </Link>
                    );
                })}
            </nav>
            {/* Contenedor Inferior: Acción de Crear y enlaces secundarios */}
            <div className="flex flex-col gap-6 pt-6 border-t border-white/10">

                {/* Cerrar sesión: cierra la sesión de Supabase antes de salir */}
                <div className="flex flex-col gap-1">
                    <button
                        onClick={handleCerrarSesion}
                        className="group flex items-center gap-3 py-3 px-4 rounded-lg transition-all text-zinc-300 hover:bg-white/5 hover:text-white font-medium cursor-pointer"
                    >
                        <span className="text-sm">Cerrar Sesión</span>
                        <span className="material-symbols-outlined">logout</span>
                    </button>
                </div>
            </div>
        </div>
    );
}