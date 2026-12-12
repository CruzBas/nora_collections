import React, { useState } from 'react';
import { Tarea } from './types';

interface TareasProps {
    tareas: Tarea[];
    onAddTarea?: (nombre: string, descripcion: string) => void;
    onCompletarTarea?: (id: string) => void;
}

export default function Tareas({ tareas, onAddTarea, onCompletarTarea }: TareasProps) {
    const [isAdding, setIsAdding] = useState(false);
    const [nombre, setNombre] = useState('');
    const [descripcion, setDescripcion] = useState('');

    const handleSave = () => {
        if (nombre.trim() && descripcion.trim() && onAddTarea) {
            onAddTarea(nombre, descripcion);
            setNombre('');
            setDescripcion('');
            setIsAdding(false);
        }
    };

    return (
        <section className="flex flex-col gap-6 ">
            <div className="bg-white border-t-[3px] border-t-emerald-500 border-x border-b border-nora-line rounded-xl p-6 shadow-sm flex flex-col gap-6 w-full lg:w-[900px] ">
                <h2 className="text-base font-semibold text-zinc-900 flex justify-between items-center">
                    Tareas pendientes
                    <button
                        onClick={() => setIsAdding(!isAdding)}
                        className="material-symbols-outlined hover:text-emerald-500 cursor-pointer"
                    >
                        {isAdding ? 'close' : 'add'}
                    </button>
                </h2>

                {isAdding && (
                    <div className="bg-nora-bg border border-nora-line rounded-xl p-4 flex flex-col gap-3">
                        <input
                            type="text"
                            placeholder="Nombre de la tarea"
                            className="w-full border border-nora-line rounded p-2 text-sm"
                            value={nombre}
                            onChange={e => setNombre(e.target.value)}
                        />
                        <textarea
                            placeholder="Descripción"
                            className="w-full border border-nora-line rounded p-2 text-sm resize-none h-20"
                            value={descripcion}
                            onChange={e => setDescripcion(e.target.value)}
                        />
                        <button
                            onClick={handleSave}
                            className="bg-emerald-500 text-white font-semibold px-4 py-2 rounded self-end text-sm hover:bg-emerald-600 transition-colors"
                        >
                            Guardar Tarea
                        </button>
                    </div>
                )}

                {tareas.length > 0 ? (
                    <>

                        {tareas.map((tarea) => (
                            <div
                                key={tarea.id}
                                className="bg-nora-bg border border-nora-line rounded-xl p-4 flex flex-col gap-3 relative overflow-hidden"
                            >
                                <div className="flex items-center justify-between border-b border-nora-line pb-2 mt-2">
                                    <span className="text-[9px] font-semibold tracking-widest text-zinc-400 uppercase">
                                        {tarea.nombre}
                                    </span>

                                    <button
                                        onClick={() => onCompletarTarea && onCompletarTarea(tarea.id)}
                                        className="material-symbols-outlined hover:text-emerald-500 cursor-pointer"
                                    >
                                        check
                                    </button>
                                </div>
                                <p className="text-md text-nora-blue-hover font-semibold" >{tarea.descripcion}</p>
                            </div>
                        ))}

                    </>
                ) : (
                    <p>No hay tareas</p>
                )}

            </div>

        </section>
    );
}