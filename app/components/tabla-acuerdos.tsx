'use client'
import { useState } from "react";
import { CuentaCartera, Acuerdo } from "@/app/components/types";
import { formatColones } from "@/lib/formato";
import ModalHistorialPagos from "./modal-historial-pagos";

interface TablaAcuerdosProps {
    acuerdos: Acuerdo[];
    onEdit: (acuerdo: Acuerdo) => void;
    onDelete: (id: string) => void;
    onActualizarAcuerdo?: (id: string, updates: Partial<Acuerdo> & { deleted?: boolean }) => void;
    onActualizarCuenta?: (id: string, updates: Partial<CuentaCartera>) => void;
}

export default function TablaAcuerdos({
    acuerdos,
    onEdit,
    onDelete,
    onActualizarAcuerdo,
    onActualizarCuenta,
}: TablaAcuerdosProps) {
    const [acuerdoSeleccionado, setAcuerdoSeleccionado] = useState<Acuerdo | null>(null);

    return (
        <>
        <section className="bg-white border border-nora-line rounded-xl shadow-sm lg:col-span-2 overflow-hidden">
            {/* Encabezado de la sección con enlace a vista completa */}
            <div className="p-6 border-b border-nora-line flex items-center justify-between">
                <h3 className="text-base font-semibold text-zinc-900">Cartera Prioritaria</h3>

            </div>

            {/* Tabla interactiva de cuentas */}
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-zinc-50/50 border-b border-nora-line text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                            <th className="py-4 px-6">Pagos</th>
                            <th className="py-4 px-6">Nombre</th>
                            <th className="py-4 px-6">Fecha de Vencimiento</th>
                            <th className="py-4 px-6">Monto del Acuerdo</th>
                            <th className="py-4 px-6">Fecha de Pago</th>
                            <th className="py-4 px-6 text-center">Acciones</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                        {acuerdos.length > 0 ? (
                            acuerdos.map((acuerdo) => (
                                <tr key={acuerdo.id} className="hover:bg-zinc-50/30 transition-colors">
                                    <td className="py-4 px-6 text-sm font-semibold text-zinc-900">
                                        <button
                                            onClick={() => setAcuerdoSeleccionado(acuerdo)}
                                            className="text-nora-blue hover:text-nora-blue-hover font-semibold transition-colors cursor-pointer"
                                        >
                                            Ver historial de pagos
                                        </button>
                                    </td>
                                    <td className="py-4 px-6 text-sm font-semibold text-zinc-900">{acuerdo.persona}</td>


                                    <td className="py-4 px-6">
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-zinc-800">{acuerdo.fechaVencimiento}</span>
                                            <span className="text-[11px] text-zinc-400 font-medium">
                                                Total de la Deuda: {formatColones(acuerdo.montodeuda)}
                                            </span>
                                        </div>
                                    </td>

                                    <td className="py-4 px-6 text-sm font-semibold text-zinc-900">
                                        {formatColones(acuerdo.montoAcuerdo)}
                                    </td>

                                    <td className="py-4 px-6">
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-zinc-800">{acuerdo.fechaPago}</span>

                                        </div>
                                    </td>

                                    <td className="py-4 px-6 text-center">
                                        <div className="flex justify-center gap-2">
                                            <button onClick={() => onEdit(acuerdo)} className="text-nora-blue hover:text-nora-blue-hover transition-colors" title="Editar">
                                                <span className="material-symbols-outlined text-[20px]">edit</span>
                                            </button>
                                            <button onClick={() => onDelete(acuerdo.id)} className="text-red-600 hover:text-red-800 transition-colors" title="Eliminar">
                                                <span className="material-symbols-outlined text-[20px]">delete</span>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            // Mensaje de estado vacío cuando no hay resultados de búsqueda
                            <tr>
                                <td colSpan={5} className="py-8 text-center text-sm text-zinc-400 font-medium">
                                    No se encontraron cuentas asociadas.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </section>
        {acuerdoSeleccionado && (
            <ModalHistorialPagos
                acuerdo={acuerdoSeleccionado}
                onClose={() => setAcuerdoSeleccionado(null)}
                onActualizarAcuerdo={(id, updates) => {
                    setAcuerdoSeleccionado((prev) =>
                        prev && prev.id === id ? { ...prev, ...updates } : prev
                    );
                    onActualizarAcuerdo?.(id, updates);
                }}
                onActualizarCuenta={onActualizarCuenta}
            />
        )}
        </>
    )
}