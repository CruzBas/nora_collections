// Componente de resumen de actividad diaria del colector
// Muestra métricas de contacto y un plan de pagos activo

export default function ActividadHoy() {
  return (
    <section className="flex flex-col gap-6">
      {/* Banner de Próximamente */}
      <div className="bg-white border border-nora-line rounded-xl p-6 shadow-sm flex flex-col items-center justify-center text-center relative overflow-hidden min-h-[380px] group">
        {/* Efectos de fondo decorativos */}
        <div className="absolute -top-16 -right-16 w-40 h-40 bg-blue-100/50 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-indigo-100/40 rounded-full blur-3xl pointer-events-none" />

        {/* Badge de Próximamente */}
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-nora-blue-hover border border-blue-200/60 mb-4 tracking-wide uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-nora-blue animate-pulse" />
          Próximamente
        </span>

        {/* Ícono destacado */}
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-nora-blue to-nora-blue flex items-center justify-center text-white shadow-md shadow-nora-blue/20 mb-4 group-hover:scale-105 transition-transform duration-300">
          <span className="material-symbols-outlined text-2xl">rocket_launch</span>
        </div>

        {/* Título y descripción */}
        <h3 className="text-base font-semibold text-zinc-900 mb-2">
          Registro de Actividad Diaria
        </h3>
        <p className="text-xs text-zinc-500 leading-relaxed max-w-xs mb-5">
          Muy pronto podrás monitorear y registrar llamadas, correos automáticos, SMS y el avance en planes de pago directamente desde aquí.
        </p>

        {/* Tags de características futuras */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-600 bg-zinc-100/80 px-2.5 py-1 rounded-lg">
            <span className="material-symbols-outlined text-xs text-nora-blue">phone</span>
            Llamadas
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-600 bg-zinc-100/80 px-2.5 py-1 rounded-lg">
            <span className="material-symbols-outlined text-xs text-teal-600">mail</span>
            Correos
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-600 bg-zinc-100/80 px-2.5 py-1 rounded-lg">
            <span className="material-symbols-outlined text-xs text-nora-blue">sms</span>
            SMS
          </span>
        </div>
      </div>

      {/* CONTENIDO ANTERIOR COMENTADO
      <div className="bg-white border border-nora-line rounded-xl p-6 shadow-sm flex flex-col gap-6">
        <h3 className="text-base font-semibold text-zinc-900">Actividad (Hoy)</h3>

        <div className="bg-nora-bg border border-nora-line rounded-xl p-4 flex flex-col gap-3 relative overflow-hidden">
          <div className="flex items-center justify-between border-b border-nora-line pb-2">
            <span className="text-[9px] font-semibold tracking-widest text-zinc-400 uppercase">
              Plan de Pagos Activo
            </span>
            <span className="text-[10px] font-semibold text-nora-blue">89% Ejecutado</span>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex justify-between items-baseline">
              <span className="text-sm font-semibold text-zinc-800">Acuerdo #AC-9012</span>
              <span className="text-[11px] font-semibold text-zinc-400">₡3,500 / ₡8,900</span>
            </div>
            <div className="w-full bg-zinc-200/60 h-1.5 rounded-full overflow-hidden mt-1">
              <div className="bg-nora-blue h-full w-[89%]" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between bg-nora-bg border border-zinc-100 p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <span className="p-2 bg-blue-50 text-nora-blue rounded-lg">
                <span className="material-symbols-outlined">phone</span>
              </span>
              <span className="text-sm font-semibold text-zinc-700">Llamadas</span>
            </div>
            <span className="text-lg font-semibold text-zinc-900">45</span>
          </div>

          <div className="flex items-center justify-between bg-nora-bg border border-zinc-100 p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <span className="p-2 bg-teal-50 text-teal-600 rounded-lg">
                <span className="material-symbols-outlined">mail</span>
              </span>
              <span className="text-sm font-semibold text-zinc-700">Correos Enviados</span>
            </div>
            <span className="text-lg font-semibold text-zinc-900">120</span>
          </div>

          <div className="flex items-center justify-between bg-nora-bg border border-zinc-100 p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <span className="p-2 bg-indigo-50 text-nora-blue rounded-lg">
                <span className="material-symbols-outlined">sms</span>
              </span>
              <span className="text-sm font-semibold text-zinc-700">SMS Enviados</span>
            </div>
            <span className="text-lg font-semibold text-zinc-900">85</span>
          </div>
        </div>
      </div>
      */}
    </section>
  );
}
