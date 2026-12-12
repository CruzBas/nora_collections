"use client";

import { useEffect, useState } from "react";
import { Cliente, CuentaCartera, ESTADO_NUEVA, Perfil } from "@/app/components/types";
import { DatosCuenta, crearCuentas, fetchCollectors, fetchCuentasCartera } from "@/lib/appdata";
import { fetchClientes } from "@/lib/clientes";
import { DiferenciaSaldo, FilaFactura, cargarFacturas, fetchNumerosFactura } from "@/lib/pagos";
import { leerCSV, leerFecha, leerMonto, normalizarEncabezado, valor } from "@/lib/csv";
import { formatMonto } from "@/lib/formato";

type Modo = "cuentas" | "facturas";
interface Revision<T> {
  validas: { linea: number; dato: T; moneda: string; monto: number; resumen: string }[];
  errores: { linea: number; mensaje: string }[];
}

const PLANTILLAS: Record<Modo, string> = {
  cuentas: "deudor,identificacion,telefono,correo,cliente,moneda,saldo,collector\nJuan Pérez,1-2345-6789,8888 8888,juan@correo.com,Dias Verdes S.A.,CRC,150000,\n",
  facturas: "identificacion,deudor,numero,vencimiento,monto\n1-2345-6789,Juan Pérez,F-001,2026-10-31,150000\n",
};

const nombreNormal = (t: string) => normalizarEncabezado(t);

function totales(filas: { moneda: string; monto: number }[]): string {
  const t = new Map<string, number>();
  filas.forEach((f) => t.set(f.moneda, (t.get(f.moneda) ?? 0) + f.monto));
  return t.size ? Array.from(t, ([m, v]) => formatMonto(v, m)).join(" + ") : formatMonto(0);
}

// Carga de cuentas o facturas desde CSV (Excel: «Guardar como» CSV). Antes de
// guardar muestra filas válidas, total por moneda y errores. Solo admin.
export default function ImportarCSV({ onListo, onCerrar }: { onListo: () => void; onCerrar: () => void }) {
  const [modo, setModo] = useState<Modo>("cuentas");
  const [contexto, setContexto] = useState<{ cuentas: CuentaCartera[]; clientes: Cliente[]; collectors: Perfil[]; numeros: { cuentaId: string; numero: string }[] } | null>(null);
  const [archivo, setArchivo] = useState<string>("");
  const [revCuentas, setRevCuentas] = useState<Revision<DatosCuenta> | null>(null);
  const [revFacturas, setRevFacturas] = useState<Revision<FilaFactura> | null>(null);
  const [diferencias, setDiferencias] = useState<DiferenciaSaldo[] | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const cargarContexto = () =>
    Promise.all([fetchCuentasCartera(), fetchClientes(true), fetchCollectors(), fetchNumerosFactura()]).then(([cuentas, clientes, collectors, numeros]) =>
      setContexto({ cuentas, clientes, collectors, numeros })
    );

  useEffect(() => {
    cargarContexto();
  }, []);

  const reiniciar = () => {
    setArchivo("");
    setRevCuentas(null);
    setRevFacturas(null);
    setDiferencias(null);
  };

  const revisarCuentas = (texto: string) => {
    if (!contexto) return;
    const { filas } = leerCSV(texto);
    const rev: Revision<DatosCuenta> = { validas: [], errores: [] };
    const vistas = new Set<string>();
    filas.forEach((f, i) => {
      const linea = i + 2;
      const errores: string[] = [];
      const deudor = valor(f, "deudor", "nombre");
      if (!deudor) errores.push("falta el deudor");
      const nombreCliente = valor(f, "cliente", "empresa");
      const cliente = nombreCliente
        ? contexto.clientes.find((c) => nombreNormal(c.nombre) === nombreNormal(nombreCliente))
        : contexto.clientes.length === 1 ? contexto.clientes[0] : undefined;
      if (!cliente) errores.push(nombreCliente ? `el cliente «${nombreCliente}» no existe o está inactivo` : "falta el cliente");
      const monedaTexto = valor(f, "moneda").toUpperCase();
      const moneda = !monedaTexto || monedaTexto === "₡" || monedaTexto === "CRC" ? "CRC" : monedaTexto === "$" || monedaTexto === "USD" ? "USD" : "";
      if (!moneda) errores.push(`moneda «${monedaTexto}» no válida (CRC o USD)`);
      const saldo = leerMonto(valor(f, "saldo", "monto", "saldo_vencido"));
      if (!(saldo >= 0)) errores.push("saldo no válido");
      const correo = valor(f, "correo", "email");
      if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) errores.push(`correo «${correo}» no válido`);
      const emailCollector = valor(f, "collector", "correo_collector");
      const collector = emailCollector ? contexto.collectors.find((c) => c.email.toLowerCase() === emailCollector.toLowerCase()) : null;
      if (emailCollector && !collector) errores.push(`collector «${emailCollector}» no existe`);
      const cedula = valor(f, "identificacion", "cedula");

      if (cliente && deudor) {
        const clave = `${cliente.id}|${cedula ? `c:${cedula}` : `n:${nombreNormal(deudor)}`}`;
        const existe = contexto.cuentas.some(
          (c) => c.clienteId === cliente.id && (cedula ? c.cedula === cedula : nombreNormal(c.cliente) === nombreNormal(deudor))
        );
        if (existe) errores.push("la cuenta ya existe");
        else if (vistas.has(clave)) errores.push("repetida en el archivo");
        vistas.add(clave);
      }

      if (errores.length) {
        rev.errores.push({ linea, mensaje: errores.join("; ") });
        return;
      }
      rev.validas.push({
        linea,
        moneda,
        monto: saldo,
        resumen: `${deudor} · ${cliente!.nombre}`,
        dato: {
          cliente: deudor,
          clienteId: cliente!.id,
          cedula: cedula || null,
          telefono: valor(f, "telefono", "celular") || null,
          correo: correo || null,
          moneda,
          saldoVencido: saldo,
          collectorId: collector?.id ?? null,
          estado: ESTADO_NUEVA,
        },
      });
    });
    setRevCuentas(rev);
  };

  const revisarFacturas = (texto: string) => {
    if (!contexto) return;
    const { filas } = leerCSV(texto);
    const rev: Revision<FilaFactura> = { validas: [], errores: [] };
    const vistas = new Set<string>();
    filas.forEach((f, i) => {
      const linea = i + 2;
      const errores: string[] = [];
      const cedula = valor(f, "identificacion", "cedula");
      const deudor = valor(f, "deudor", "nombre");
      const candidatas = cedula
        ? contexto.cuentas.filter((c) => c.cedula === cedula)
        : deudor ? contexto.cuentas.filter((c) => nombreNormal(c.cliente) === nombreNormal(deudor)) : [];
      if (candidatas.length === 0) errores.push(cedula || deudor ? "no se encontró la cuenta" : "falta la identificación o el deudor");
      if (candidatas.length > 1) errores.push("coincide con varias cuentas; usa la identificación");
      const cuenta = candidatas.length === 1 ? candidatas[0] : null;
      const numero = valor(f, "numero", "factura", "numero_factura");
      if (!numero) errores.push("falta el número de factura");
      const vencimiento = leerFecha(valor(f, "vencimiento", "fecha_vencimiento"));
      if (vencimiento === "") errores.push("vencimiento no válido (usa 2026-12-31 o 31/12/2026)");
      const monto = leerMonto(valor(f, "monto", "saldo"));
      if (!(monto > 0)) errores.push("monto no válido");
      if (cuenta && numero) {
        const clave = `${cuenta.id}|${numero}`;
        if (contexto.numeros.some((n) => n.cuentaId === cuenta.id && n.numero === numero)) errores.push("la factura ya está cargada");
        else if (vistas.has(clave)) errores.push("repetida en el archivo");
        vistas.add(clave);
      }
      if (errores.length) {
        rev.errores.push({ linea, mensaje: errores.join("; ") });
        return;
      }
      rev.validas.push({
        linea,
        moneda: cuenta!.moneda ?? "CRC",
        monto,
        resumen: `${cuenta!.cliente} · ${numero}`,
        dato: { cuentaId: cuenta!.id, numero, vencimiento, monto },
      });
    });
    setRevFacturas(rev);
  };

  const leerArchivo = async (file: File | undefined) => {
    reiniciar();
    setMensaje(null);
    if (!file) return;
    const texto = await file.text();
    setArchivo(file.name);
    if (modo === "cuentas") revisarCuentas(texto);
    else revisarFacturas(texto);
  };

  const guardar = async (confirmar = false) => {
    setGuardando(true);
    setMensaje(null);
    if (modo === "cuentas" && revCuentas) {
      const { error } = await crearCuentas(revCuentas.validas.map((v) => v.dato));
      setGuardando(false);
      if (error) return setMensaje({ tipo: "error", texto: `No se guardó nada: ${error.message}` });
      setMensaje({ tipo: "ok", texto: `${revCuentas.validas.length} cuenta(s) creadas.` });
    } else if (modo === "facturas" && revFacturas) {
      const r = await cargarFacturas(revFacturas.validas.map((v) => v.dato), confirmar);
      setGuardando(false);
      if (r.error) return setMensaje({ tipo: "error", texto: `No se guardó nada: ${r.error.message}` });
      if (!r.guardado) return setDiferencias(r.diferencias);
      setMensaje({ tipo: "ok", texto: `${revFacturas.validas.length} factura(s) cargadas.` });
    }
    reiniciar();
    cargarContexto();
    onListo();
  };

  const descargarPlantilla = () => {
    const blob = new Blob(["\uFEFF" + PLANTILLAS[modo]], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `plantilla_${modo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rev = modo === "cuentas" ? revCuentas : revFacturas;

  return (
    <section className="bg-white border border-nora-line rounded-xl p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900">Cargar desde CSV</h2>
        <button type="button" onClick={onCerrar} className="text-sm text-zinc-600 hover:underline">Cerrar</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-nora-line overflow-hidden" role="group" aria-label="Qué cargar">
          {(["cuentas", "facturas"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={modo === m} onClick={() => { setModo(m); reiniciar(); setMensaje(null); }}
              className={`h-10 px-4 text-sm font-medium ${modo === m ? "bg-nora-blue text-white" : "bg-white text-zinc-700"}`}>
              {m === "cuentas" ? "Cuentas" : "Facturas"}
            </button>
          ))}
        </div>
        <button type="button" onClick={descargarPlantilla} className="text-sm font-semibold text-nora-blue hover:underline">Descargar plantilla</button>
      </div>

      <p className="text-xs text-zinc-600">
        {modo === "cuentas"
          ? "Columnas: deudor, identificacion, telefono, correo, cliente, moneda (CRC o USD), saldo y collector (correo). Desde Excel: Archivo › Guardar como › CSV."
          : "Columnas: identificacion (o deudor), numero, vencimiento y monto. Las facturas reales reemplazan el «saldo inicial» de la cuenta; si el saldo cambia, se te pide confirmar la diferencia."}
      </p>

      <label className="text-sm text-zinc-700 flex flex-col gap-1">
        Archivo CSV
        <input key={`${modo}-${archivo}`} type="file" accept=".csv,text/csv" onChange={(e) => leerArchivo(e.target.files?.[0])} disabled={!contexto} className="text-sm" />
      </label>

      {mensaje && (
        <p role={mensaje.tipo === "error" ? "alert" : "status"} className={`text-xs font-medium p-3 rounded-lg border ${mensaje.tipo === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
          {mensaje.texto}
        </p>
      )}

      {rev && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-nora-line p-3"><p className="text-xs text-zinc-500">Filas válidas</p><p className="text-xl font-semibold text-zinc-900">{rev.validas.length}</p></div>
            <div className="rounded-lg border border-nora-line p-3"><p className="text-xs text-zinc-500">Total</p><p className="text-xl font-semibold text-zinc-900">{totales(rev.validas)}</p></div>
            <div className={`rounded-lg border p-3 ${rev.errores.length ? "border-red-200 bg-red-50" : "border-nora-line"}`}><p className="text-xs text-zinc-500">Filas con errores</p><p className="text-xl font-semibold text-zinc-900">{rev.errores.length}</p></div>
          </div>

          {rev.errores.length > 0 && (
            <ul className="text-xs text-red-700 max-h-40 overflow-y-auto border border-red-200 rounded-lg p-3 flex flex-col gap-1">
              {rev.errores.map((e) => <li key={e.linea}>Fila {e.linea}: {e.mensaje}</li>)}
            </ul>
          )}

          {rev.validas.length > 0 && (
            <ul className="text-xs text-zinc-700 max-h-40 overflow-y-auto border border-nora-line rounded-lg p-3 flex flex-col gap-1">
              {rev.validas.map((v) => <li key={v.linea}>Fila {v.linea}: {v.resumen} · {formatMonto(v.monto, v.moneda)}</li>)}
            </ul>
          )}

          {diferencias && diferencias.length > 0 && (
            <div role="alert" className="text-xs p-3 rounded-lg border bg-amber-50 text-amber-900 border-amber-200 flex flex-col gap-1">
              <p className="font-semibold">El saldo de estas cuentas cambia con las facturas. Confirma las diferencias para guardar:</p>
              {diferencias.map((d) => {
                const moneda = contexto?.cuentas.find((c) => c.id === d.cuentaId)?.moneda ?? "CRC";
                return <p key={d.cuentaId}>{d.deudor}: {formatMonto(d.saldoActual, moneda)} → {formatMonto(d.saldoNuevo, moneda)} ({formatMonto(d.saldoNuevo - d.saldoActual, moneda)})</p>;
              })}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={reiniciar} className="h-10 px-4 rounded-lg border border-nora-line text-sm font-semibold">Descartar</button>
            {diferencias && diferencias.length > 0 ? (
              <button type="button" disabled={guardando} onClick={() => guardar(true)} className="h-10 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-semibold">Confirmar diferencias y guardar</button>
            ) : (
              <button type="button" disabled={guardando || rev.validas.length === 0} onClick={() => guardar(false)} className="h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-nora-blue/50 text-white text-sm font-semibold">
                {guardando ? "Guardando..." : `Guardar ${rev.validas.length} fila(s) válidas`}
              </button>
            )}
          </div>
          {rev.errores.length > 0 && rev.validas.length > 0 && (
            <p className="text-xs text-zinc-500 text-right">Las filas con errores no se guardan; corrígelas y vuelve a cargarlas.</p>
          )}
        </div>
      )}
    </section>
  );
}
