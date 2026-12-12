import BarraSuperior from "@/app/components/barra-superior";
import PortalResumenVista from "@/app/components/portal-resumen";

export default function Portal() {
  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Resumen de cartera" />
      <main className="p-4 md:p-8 max-w-5xl">
        <PortalResumenVista />
      </main>
    </div>
  );
}
