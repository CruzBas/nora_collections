"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BarraSuperior from "@/app/components/barra-superior";
import { CuentaCartera } from "@/app/components/types";
import { fetchCuentasCartera } from "@/lib/appdata";
import { actualizarCampoCuenta } from "@/lib/gestion";
import { Factura, actualizarVencimiento, fetchFacturasSinVencimiento } from "@/lib/pagos";
import { rutaCuenta } from "@/lib/rutas";
import { formatFecha, formatMonto } from "@/lib/formato";

type Campo = "telefono" | "correo" | "cedula";
type EstadoCelda = { tipo: "guardando" | "ok" | "error"; texto?: string };

const COLUMNAS: { campo: Campo; titulo: string; tipo: string; placeholder: string }[] = [
  { campo: "telefono", titulo: "Teléfono", tipo: "tel", placeholder: "8888 8888" },
  { campo: "correo", titulo: "Correo", tipo: "email", placeholder: "correo@ejemplo.com" },
  { campo: "cedula", titulo: "Cédula", tipo: "text", placeholder: "1-2345-6789" },
];

// Tabla para completar los datos de todas las cuentas. Cada campo se guarda
// al salir de él; un teléfono de 8 dígitos se guarda con +506.
export default function CompletarDatos() {
  const pathname = usePathname();
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [cargando, setCargando] = useState(true);
  const [celdas, setCeldas] = useState<Record<string, EstadoCelda>>({});
  const [soloIncompletas, setSoloIncompletas] = useState(true);
  const [sinVencimiento, setSinVencimiento] = useState<Factura[]>([]);

  useEffect(() => {
    Promise.all([fetchCuentasCartera(), fetchFacturasSinVencimiento()]).then(([c, f]) => {
      setCuentas(c.sort((a, b) => a.cliente.localeCompare(b.cliente)));
      setSinVencimiento(f);
      setCargando(false);
    });
  }, []);

  const guardarVencimiento = async (factura: Factura, valor: string) => {
    if (!valor) return;
    const clave = `${factura.cuentaId}-vencimiento`;
    setCeldas((c) => ({ ...c, [clave]: { tipo: "guardando" } }));
    const { error } = await actualizarVencimiento(factura.id, valor);
    setCeldas((c) => ({ ...c, [clave]: error ? { tipo: "error", texto: error.message } : { tipo: "ok" } }));
  };

  const guardar = async (cuenta: CuentaCartera, campo: Campo, input: HTMLInputElement) => {
    const anterior = (cuenta[campo] as string | null | undefined) ?? "";
    if (input.value.trim() === anterior) return;
    const clave = `${cuenta.id}-${campo}`;
    setCeldas((c) => ({ ...c, [clave]: { tipo: "guardando" } }));
    const { data, error } = await actualizarCampoCuenta(cuenta.id, campo, input.value);
    if (error) {
      setCeldas((c) => ({ ...c, [clave]: { tipo: "error", texto: error.message } }));
      return;
    }
    input.value = data ?? "";
    setCuentas((prev) => prev.map((x) => (x.id === cuenta.id ? { ...x, [campo]: data } : x)));
    setCeldas((c) => ({ ...c, [clave]: { tipo: "ok" } }));
  };

  const faltaVencimiento = (id: string) => sinVencimiento.filter((f) => f.cuentaId === id);
  const tocada = (id: string) => ["telefono", "correo", "cedula", "vencimiento"].some((k) => celdas[`${id}-${k}`]);
  const visibles = soloIncompletas
    ? cuentas.filter((c) => !c.telefono || !c.correo || !c.cedula || faltaVencimiento(c.id).length > 0 || tocada(c.id))
    : cuentas;

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Completar datos" />
      <main className="p-4 md:p-8 flex flex-col gap-5">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">Completar datos</h1>
            <p className="text-sm text-zinc-600">Cada campo se guarda al salir de él. Los teléfonos de 8 dígitos se guardan con +506. El vencimiento hace que la mora y la comisión se calculen.</p>
          </div>
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" checked={soloIncompletas} onChange={(e) => setSoloIncompletas(e.target.checked)} className="h-4 w-4 accent-nora-blue" />
            Solo cuentas con datos faltantes
          </label>
        </div>

        {cargando ? (
          <p className="text-sm text-zinc-400">Cargando...</p>
        ) : visibles.length === 0 ? (
          <p className="text-sm text-zinc-600">Todas las cuentas tienen sus datos completos.</p>
        ) : (
          <div className="bg-white border border-nora-line rounded-xl overflow-x-auto">
            <table className="w-full text-left min-w-[900px]">
              <thead>
                <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                  <th className="py-3 px-4">Deudor</th>
                  {COLUMNAS.map((c) => <th key={c.campo} className="py-3 px-4">{c.titulo}</th>)}
                  <th className="py-3 px-4">Vencimiento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibles.map((cuenta) => (
                  <tr key={cuenta.id} className="align-top">
                    <td className="py-2 px-4">
                      <Link href={rutaCuenta(pathname, cuenta.id)} className="text-sm font-medium text-nora-blue hover:underline">{cuenta.cliente}</Link>
                      <p className="text-xs text-zinc-500">{formatMonto(cuenta.saldoVencido, cuenta.moneda)}</p>
                    </td>
                    {COLUMNAS.map((col) => {
                      const estado = celdas[`${cuenta.id}-${col.campo}`];
                      return (
                        <td key={col.campo} className="py-2 px-4">
                          <input
                            type={col.tipo}
                            defaultValue={(cuenta[col.campo] as string | null | undefined) ?? ""}
                            placeholder={col.placeholder}
                            aria-label={`${col.titulo} de ${cuenta.cliente}`}
                            onBlur={(e) => guardar(cuenta, col.campo, e.currentTarget)}
                            className={`w-full h-10 px-3 border rounded-lg text-sm outline-none focus:border-nora-blue ${estado?.tipo === "error" ? "border-red-400" : "border-nora-line"}`}
                          />
                          {estado && (
                            <p role={estado.tipo === "error" ? "alert" : "status"} className={`text-[11px] mt-1 ${estado.tipo === "error" ? "text-red-600" : estado.tipo === "ok" ? "text-emerald-700" : "text-zinc-500"}`}>
                              {estado.tipo === "guardando" ? "Guardando..." : estado.tipo === "ok" ? "Guardado" : `No se guardó: ${estado.texto}`}
                            </p>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-2 px-4">
                      {(() => {
                        const pendientes = faltaVencimiento(cuenta.id);
                        const estado = celdas[`${cuenta.id}-vencimiento`];
                        if (pendientes.length === 0) {
                          return <span className="text-sm text-zinc-600">{cuenta.vencimientoPendiente ? formatFecha(cuenta.vencimientoPendiente) : "—"}</span>;
                        }
                        if (pendientes.length > 1) {
                          return <Link href={rutaCuenta(pathname, cuenta.id)} className="text-sm text-nora-blue hover:underline">{pendientes.length} facturas sin vencimiento</Link>;
                        }
                        return (
                          <>
                            <input
                              type="date"
                              aria-label={`Vencimiento de ${cuenta.cliente}`}
                              onBlur={(e) => guardarVencimiento(pendientes[0], e.currentTarget.value)}
                              className={`w-full h-10 px-3 border rounded-lg text-sm outline-none focus:border-nora-blue ${estado?.tipo === "error" ? "border-red-400" : "border-nora-line"}`}
                            />
                            {estado && (
                              <p role={estado.tipo === "error" ? "alert" : "status"} className={`text-[11px] mt-1 ${estado.tipo === "error" ? "text-red-600" : estado.tipo === "ok" ? "text-emerald-700" : "text-zinc-500"}`}>
                                {estado.tipo === "guardando" ? "Guardando..." : estado.tipo === "ok" ? "Guardado" : `No se guardó: ${estado.texto}`}
                              </p>
                            )}
                          </>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
