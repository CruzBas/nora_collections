"use client";

import { CuentaCartera } from "@/app/components/types";
import { formatPorMoneda } from "@/lib/formato";
import { diasMora } from "@/lib/pagos";

// Tramos de antigüedad según el vencimiento de la factura más antigua con saldo.
const TRAMOS_ANTIGUEDAD = [
  { clave: "al_dia", nombre: "Al día", cumple: (d: number | null) => d === 0 },
  { clave: "1_30", nombre: "1 a 30 días", cumple: (d: number | null) => d !== null && d >= 1 && d <= 30 },
  { clave: "31_60", nombre: "31 a 60 días", cumple: (d: number | null) => d !== null && d >= 31 && d <= 60 },
  { clave: "61_90", nombre: "61 a 90 días", cumple: (d: number | null) => d !== null && d >= 61 && d <= 90 },
  { clave: "mas_90", nombre: "Más de 90 días", cumple: (d: number | null) => d !== null && d > 90 },
  { clave: "sin_fecha", nombre: "Sin fecha", cumple: (d: number | null) => d === null },
];

function Tabla({ titulo, filas }: { titulo: string; filas: { clave: string; nombre: string; cuentas: CuentaCartera[] }[] }) {
  return (
    <section className="bg-white border border-nora-line rounded-xl overflow-hidden">
      <h2 className="p-5 border-b border-nora-line text-base font-semibold text-zinc-900">{titulo}</h2>
      <table className="w-full text-left">
        <thead>
          <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
            <th className="py-2 px-5"><span className="sr-only">Grupo</span></th>
            <th className="py-2 px-5 text-right">Cuentas</th>
            <th className="py-2 px-5 text-right">Saldo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {filas.map((f) => (
            <tr key={f.clave}>
              <td className="py-2 px-5 text-sm text-zinc-800">{f.nombre}</td>
              <td className="py-2 px-5 text-sm text-zinc-700 text-right">{f.cuentas.length}</td>
              <td className="py-2 px-5 text-sm font-semibold text-zinc-900 text-right whitespace-nowrap">
                {formatPorMoneda(f.cuentas.map((c) => ({ moneda: c.moneda, monto: c.saldoVencido })))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// Cartera por estado y por antigüedad (solo cuentas con saldo en antigüedad).
export default function ResumenCartera({ cuentas }: { cuentas: CuentaCartera[] }) {
  const porEstado = new Map<string, { clave: string; nombre: string; cuentas: CuentaCartera[] }>();
  cuentas.forEach((c) => {
    const f = porEstado.get(c.estado) ?? { clave: c.estado, nombre: c.estadoNombre, cuentas: [] };
    f.cuentas.push(c);
    porEstado.set(c.estado, f);
  });
  const conSaldo = cuentas.filter((c) => c.saldoVencido > 0);
  const porAntiguedad = TRAMOS_ANTIGUEDAD.map((t) => ({
    clave: t.clave,
    nombre: t.nombre,
    cuentas: conSaldo.filter((c) => t.cumple(diasMora(c.vencimientoPendiente))),
  })).filter((t) => t.cuentas.length > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <Tabla titulo="Cartera por estado" filas={Array.from(porEstado.values()).sort((a, b) => b.cuentas.length - a.cuentas.length)} />
      <Tabla titulo="Cartera por antigüedad" filas={porAntiguedad} />
    </div>
  );
}
