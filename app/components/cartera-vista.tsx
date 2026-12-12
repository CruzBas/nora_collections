"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cliente, CuentaCartera, EstadoCuenta, Perfil } from "@/app/components/types";
import { fetchClientes } from "@/lib/clientes";
import { fetchCollectors, fetchCuentasCartera, fetchEstados } from "@/lib/appdata";
import { actualizarEstadoEnGrupo, asignarEnGrupo } from "@/lib/gestion";
import { formatFecha, formatMonto } from "@/lib/formato";
import { rutaCuenta } from "@/lib/rutas";
import { diasMora, textoMora } from "@/lib/pagos";

interface Props {
  esAdmin: boolean;
  /** Admin: abre el formulario para editar la cuenta. */
  onEditar?: (cuenta: CuentaCartera) => void;
  /** Cambia para forzar una recarga (p. ej. tras crear una cuenta). */
  version?: number;
}

type Aviso = { tipo: "ok" | "error"; texto: string };

const ACTIVAS = "__activas";

// Filtros de mora por tramo; «Sin fecha» cuando no hay vencimiento.
const FILTROS_MORA: { clave: string; nombre: string; cumple: (d: number | null) => boolean }[] = [
  { clave: "sin_fecha", nombre: "Mora: sin fecha", cumple: (d) => d === null },
  { clave: "al_dia", nombre: "Mora: al día", cumple: (d) => d === 0 },
  { clave: "1_30", nombre: "Mora: 1 a 30 días", cumple: (d) => d !== null && d >= 1 && d <= 30 },
  { clave: "31_60", nombre: "Mora: 31 a 60 días", cumple: (d) => d !== null && d >= 31 && d <= 60 },
  { clave: "61_90", nombre: "Mora: 61 a 90 días", cumple: (d) => d !== null && d >= 61 && d <= 90 },
  { clave: "mas_90", nombre: "Mora: más de 90 días", cumple: (d) => d !== null && d > 90 },
];
const SIN_ASIGNAR = "__sin_asignar";

// Totales por moneda: nunca se suman monedas distintas.
function totalesPorMoneda(cuentas: CuentaCartera[]): string {
  const totales = new Map<string, number>();
  cuentas.forEach((c) => totales.set(c.moneda ?? "CRC", (totales.get(c.moneda ?? "CRC") ?? 0) + Number(c.saldoVencido || 0)));
  if (totales.size === 0) return formatMonto(0);
  return Array.from(totales.entries()).map(([m, t]) => formatMonto(t, m)).join(" + ");
}

// Cartera: lista con filtros, cambios en grupo y tablero por estado.
export default function CarteraVista({ esAdmin, onEditar, version = 0 }: Props) {
  const pathname = usePathname();
  const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);
  const [estados, setEstados] = useState<EstadoCuenta[]>([]);
  const [collectors, setCollectors] = useState<Perfil[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroMora, setFiltroMora] = useState("");
  const [cargando, setCargando] = useState(true);
  const [texto, setTexto] = useState("");
  const [filtroEstado, setFiltroEstado] = useState(ACTIVAS);
  const [filtroCollector, setFiltroCollector] = useState("");
  const [vista, setVista] = useState<"lista" | "tablero">("lista");
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [estadoGrupo, setEstadoGrupo] = useState("");
  const [collectorGrupo, setCollectorGrupo] = useState("");
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const cargar = useCallback(
    () =>
      Promise.all([fetchCuentasCartera(), fetchEstados(true), fetchCollectors(), fetchClientes()]).then(([c, e, col, cli]) => {
        setCuentas(c);
        setEstados(e);
        setCollectors(col);
        setClientes(cli);
        setCargando(false);
      }),
    []
  );

  useEffect(() => {
    cargar();
  }, [cargar, version]);

  const nombreCollector = useMemo(() => new Map(collectors.map((c) => [c.id, c.nombre || c.email])), [collectors]);

  const visibles = useMemo(() => {
    const q = texto.trim().toLowerCase();
    return cuentas.filter((c) => {
      if (filtroEstado === ACTIVAS ? c.estado === "pagada" : filtroEstado && c.estado !== filtroEstado) return false;
      if (filtroCliente && c.clienteId !== filtroCliente) return false;
      if (filtroMora && !FILTROS_MORA.find((f) => f.clave === filtroMora)?.cumple(diasMora(c.vencimientoPendiente))) return false;
      if (filtroCollector === SIN_ASIGNAR ? c.collectorId : filtroCollector && c.collectorId !== filtroCollector) return false;
      if (q && ![c.cliente, c.cedula, c.telefono, c.correo].some((v) => v?.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [cuentas, texto, filtroEstado, filtroCollector, filtroCliente, filtroMora]);

  const todasMarcadas = visibles.length > 0 && visibles.every((c) => seleccion.has(c.id));
  const alternarTodas = () =>
    setSeleccion(todasMarcadas ? new Set() : new Set(visibles.map((c) => c.id)));
  const alternar = (id: string) =>
    setSeleccion((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const aplicarEstado = async () => {
    if (!estadoGrupo || seleccion.size === 0) return;
    setAviso(null);
    const { data, error } = await actualizarEstadoEnGrupo(Array.from(seleccion), estadoGrupo);
    if (error) {
      setAviso({ tipo: "error", texto: `No se cambió el estado: ${error.message}` });
    } else {
      const nombre = estados.find((e) => e.clave === estadoGrupo)?.nombre ?? estadoGrupo;
      setAviso({ tipo: "ok", texto: `${data} cuenta(s) pasaron a «${nombre}».` });
      setSeleccion(new Set());
    }
    cargar();
  };

  const aplicarCollector = async () => {
    if (seleccion.size === 0) return;
    setAviso(null);
    const destino = collectorGrupo === SIN_ASIGNAR ? null : collectorGrupo;
    if (collectorGrupo === "") return;
    const { data, error } = await asignarEnGrupo(Array.from(seleccion), destino);
    if (error) {
      setAviso({ tipo: "error", texto: `No se asignaron: ${error.message}` });
    } else {
      setAviso({ tipo: "ok", texto: `${data} cuenta(s) ${destino ? `asignadas a ${nombreCollector.get(destino)}` : "quedaron sin asignar"}.` });
      setSeleccion(new Set());
    }
    cargar();
  };

  const exportarCSV = () => {
    const celda = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const encabezados = ["Deudor", "Cliente", "Cédula", "Teléfono", "Correo", "Moneda", "Saldo", "Mora", "Último pago", "Estado", "Próximo seguimiento", "Collector"];
    const filas = visibles.map((c) =>
      [c.cliente, c.clienteNombre, c.cedula, c.telefono, c.correo, c.moneda, c.saldoVencido, textoMora(c.vencimientoPendiente), c.ultPago ?? "Sin pagos", c.estadoNombre, c.proximoSeguimiento,
        c.collectorId ? nombreCollector.get(c.collectorId) : "Sin asignar"].map(celda).join(",")
    );
    const blob = new Blob(["\uFEFF" + [encabezados.join(","), ...filas].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cartera_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (cargando) return <p className="text-sm text-zinc-400">Cargando cartera...</p>;

  const activos = estados.filter((e) => e.activo);
  const control = "h-10 rounded-lg border border-nora-line bg-white px-3 text-sm";

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Filtrar por nombre, cédula, teléfono o correo"
          aria-label="Filtrar cuentas"
          className={`${control} w-full sm:w-72`}
        />
        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} aria-label="Filtrar por estado" className={control}>
          <option value={ACTIVAS}>Cartera activa</option>
          <option value="">Todos los estados</option>
          {estados.map((e) => <option key={e.clave} value={e.clave}>{e.nombre}</option>)}
        </select>
        <select value={filtroMora} onChange={(e) => setFiltroMora(e.target.value)} aria-label="Filtrar por mora" className={control}>
          <option value="">Cualquier mora</option>
          {FILTROS_MORA.map((f) => <option key={f.clave} value={f.clave}>{f.nombre}</option>)}
        </select>
        {clientes.length > 1 && (
          <select value={filtroCliente} onChange={(e) => setFiltroCliente(e.target.value)} aria-label="Filtrar por cliente" className={control}>
            <option value="">Todos los clientes</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        )}
        <select value={filtroCollector} onChange={(e) => setFiltroCollector(e.target.value)} aria-label="Filtrar por collector" className={control}>
          <option value="">Todos los collectors</option>
          <option value={SIN_ASIGNAR}>Sin asignar</option>
          {collectors.map((c) => <option key={c.id} value={c.id}>{c.nombre || c.email}</option>)}
        </select>
        <div className="flex rounded-lg border border-nora-line overflow-hidden ml-auto" role="group" aria-label="Vista">
          {(["lista", "tablero"] as const).map((v) => (
            <button key={v} type="button" onClick={() => setVista(v)} aria-pressed={vista === v}
              className={`h-10 px-3 text-sm font-medium ${vista === v ? "bg-nora-blue text-white" : "bg-white text-zinc-700"}`}>
              {v === "lista" ? "Lista" : "Tablero por estado"}
            </button>
          ))}
        </div>
        <button type="button" onClick={exportarCSV} className={`${control} font-medium hover:border-nora-blue`}>Descargar CSV</button>
      </div>

      <p className="text-sm text-zinc-600">
        {visibles.length} cuenta(s) · {totalesPorMoneda(visibles)}
      </p>

      {aviso && (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${aviso.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
          {aviso.texto}
        </p>
      )}

      {seleccion.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-white border border-nora-blue/40 rounded-xl p-3">
          <span className="text-sm font-semibold text-zinc-800">{seleccion.size} seleccionada(s)</span>
          <select value={estadoGrupo} onChange={(e) => setEstadoGrupo(e.target.value)} aria-label="Nuevo estado" className={control}>
            <option value="">Cambiar estado a…</option>
            {activos.map((e) => <option key={e.clave} value={e.clave}>{e.nombre}</option>)}
          </select>
          <button type="button" onClick={aplicarEstado} disabled={!estadoGrupo} className="h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/50 text-white text-sm font-semibold">Aplicar</button>
          {esAdmin && (
            <>
              <select value={collectorGrupo} onChange={(e) => setCollectorGrupo(e.target.value)} aria-label="Asignar a" className={control}>
                <option value="">Asignar a…</option>
                <option value={SIN_ASIGNAR}>Sin asignar</option>
                {collectors.map((c) => <option key={c.id} value={c.id}>{c.nombre || c.email}</option>)}
              </select>
              <button type="button" onClick={aplicarCollector} disabled={!collectorGrupo} className="h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/50 text-white text-sm font-semibold">Asignar</button>
            </>
          )}
          <button type="button" onClick={() => setSeleccion(new Set())} className="text-sm text-zinc-600 hover:underline ml-auto">Quitar selección</button>
        </div>
      )}

      {vista === "tablero" ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {estados.filter((e) => visibles.some((c) => c.estado === e.clave)).map((e) => {
            const delEstado = visibles.filter((c) => c.estado === e.clave);
            return (
              <div key={e.clave} className="flex-none w-64 bg-white border border-nora-line rounded-xl p-3 flex flex-col gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">{e.nombre}</h3>
                  <p className="text-xs text-zinc-500">{delEstado.length} · {totalesPorMoneda(delEstado)}</p>
                </div>
                <ul className="flex flex-col gap-1.5">
                  {delEstado.map((c) => (
                    <li key={c.id}>
                      <Link href={rutaCuenta(pathname, c.id)} className="block rounded-lg border border-nora-line px-2.5 py-2 hover:border-nora-blue">
                        <span className="block text-sm font-medium text-zinc-900 truncate">{c.cliente}</span>
                        <span className="block text-xs text-zinc-500">{formatMonto(c.saldoVencido, c.moneda)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-nora-line rounded-xl overflow-x-auto">
          <table className="w-full text-left min-w-[760px]">
            <thead>
              <tr className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase border-b border-nora-line">
                <th className="py-3 px-4 w-10">
                  <input type="checkbox" checked={todasMarcadas} onChange={alternarTodas} aria-label="Seleccionar todas" className="h-4 w-4 accent-nora-blue" />
                </th>
                <th className="py-3 px-4">Deudor</th>
                <th className="py-3 px-4">Saldo</th>
                <th className="py-3 px-4">Mora</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4">Seguimiento</th>
                <th className="py-3 px-4">Collector</th>
                {esAdmin && onEditar && <th className="py-3 px-4"><span className="sr-only">Acciones</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visibles.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-sm text-zinc-500">No hay cuentas con estos filtros.</td></tr>
              ) : (
                visibles.map((c) => (
                  <tr key={c.id} className={seleccion.has(c.id) ? "bg-blue-50/40" : ""}>
                    <td className="py-3 px-4">
                      <input type="checkbox" checked={seleccion.has(c.id)} onChange={() => alternar(c.id)} aria-label={`Seleccionar ${c.cliente}`} className="h-4 w-4 accent-nora-blue" />
                    </td>
                    <td className="py-3 px-4">
                      <Link href={rutaCuenta(pathname, c.id)} className="text-sm font-semibold text-nora-blue hover:underline">{c.cliente}</Link>
                      <p className="text-xs text-zinc-500">{[clientes.length > 1 ? c.clienteNombre : null, c.telefono || "Sin teléfono"].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="py-3 px-4 text-sm font-semibold text-zinc-900 whitespace-nowrap">{formatMonto(c.saldoVencido, c.moneda)}</td>
                    <td className={`py-3 px-4 text-sm whitespace-nowrap ${c.vencimientoPendiente ? "text-zinc-700" : "text-zinc-400"}`}>{c.saldoVencido > 0 ? textoMora(c.vencimientoPendiente) : "—"}</td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-700">{c.estadoNombre}</span>
                    </td>
                    <td className="py-3 px-4 text-sm text-zinc-700 whitespace-nowrap">{c.proximoSeguimiento ? formatFecha(c.proximoSeguimiento) : "Sin fecha"}</td>
                    <td className="py-3 px-4 text-sm text-zinc-700">{c.collectorId ? nombreCollector.get(c.collectorId) ?? "—" : "Sin asignar"}</td>
                    {esAdmin && onEditar && (
                      <td className="py-3 px-4 text-right">
                        <button type="button" onClick={() => onEditar(c)} className="text-xs font-semibold text-nora-blue hover:underline">Editar</button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
