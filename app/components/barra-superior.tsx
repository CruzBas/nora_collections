"use client";

// Props del componente de barra superior
interface BarraSuperiorProps {
  pantalla: string;

}

export default function BarraSuperior({ pantalla }: BarraSuperiorProps) {
  return (
    <header className="h-16 w-full bg-white border-b border-nora-line px-8 flex items-center justify-between sticky top-0 z-30">


      {/* Iconos de acción: notificaciones, configuración y perfil */}
      <div className="flex items-center gap-5">
        <h1 className="text-xl font-semibold text-nora-navy tracking-tight">{pantalla}</h1>



      </div>

    </header>
  );
}
