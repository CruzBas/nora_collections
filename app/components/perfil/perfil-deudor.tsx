"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import BarraSuperior from "@/app/components/barra-superior";
import { CuentaCartera, EstadoCuenta, HistorialPago, Perfil } from "@/app/components/types";
import { fetchEstados, fetchHistorialPorCuenta, fetchMiPerfil, fetchTodosLosPerfiles } from "@/lib/appdata";
import {
  Actividad, CambioEstado, Documento, Plantilla, Promesa, ResultadoRapido,
  fetchActividades, fetchColaDelDia, fetchCuenta, fetchDocumentos, fetchHistorialEstados,
  fetchPlantillas, fetchPromesas, fetchResultadosRapidos,
} from "@/lib/gestion";
import { formatFecha, formatFechaHora, formatMonto } from "@/lib/formato";
import { Factura, fetchFacturas, textoMora } from "@/lib/pagos";
import { baseStaff, rutaCuenta } from "@/lib/rutas";
import { Acuerdo, fetchAcuerdosCuenta } from "@/lib/acuerdos";
import ResultadoRapidoPanel from "./resultado-rapido";
import FormularioGestion from "./formulario-gestion";
import Contacto from "./contacto";
import Comentarios from "./comentarios";
import Documentos from "./documentos";
import Historial from "./historial";
import FacturasCuenta from "./facturas";
import PagosCuenta from "./pagos-cuenta";
import ModalPago from "./modal-pago";
import AcuerdoCuenta from "./acuerdo";

interface Datos {
  cuenta: CuentaCartera | null;
  actividades: Actividad[];
  cambios: CambioEstado[];
  pagos: HistorialPago[];
  facturas: Factura[];
  acuerdos: Acuerdo[];
  documentos: Documento[];
  promesas: Promesa[];
  estados: EstadoCuenta[];
  resultados: ResultadoRapido[];
  plantillas: Plantilla[];
  perfiles: Perfil[];
  yo: Perfil | null;
  cola: string[];
}

function Dato({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-semibold tracking-wider text-nora-sky uppercase">{titulo}</span>
      <span className="text-xl font-semibold text-white">{valor}</span>
      {detalle && <span className="text-xs text-zinc-300">{detalle}</span>}
    </div>
  );
}

// Ficha de una cuenta: pantalla principal del collector.
export default function PerfilDeudor({ cuentaId }: { cuentaId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [mostrarPago, setMostrarPago] = useState(false);

  const cargar = useCallback(
    () =>
      Promise.all([
        fetchCuenta(cuentaId), fetchActividades(cuentaId), fetchHistorialEstados(cuentaId),
        fetchHistorialPorCuenta(cuentaId), fetchDocumentos(cuentaId), fetchPromesas(cuentaId),
        fetchEstados(true), fetchResultadosRapidos(), fetchPlantillas(), fetchTodosLosPerfiles(),
        fetchMiPerfil(), fetchColaDelDia(), fetchFacturas(cuentaId), fetchAcuerdosCuenta(cuentaId),
      ]).then(([cuenta, actividades, cambios, pagos, documentos, promesas, estados, resultados, plantillas, perfiles, yo, cola, facturas, acuerdos]) =>
        setDatos({ cuenta, actividades, cambios, pagos, facturas, acuerdos, documentos, promesas, estados, resultados, plantillas, perfiles, yo, cola })
      ),
    [cuentaId]
  );

  useEffect(() => {
    cargar();
  }, [cargar]);

  const nombreEstado = useCallback(
    (clave: string | null) => (clave ? datos?.estados.find((e) => e.clave === clave)?.nombre ?? clave : "—"),
    [datos?.estados]
  );
  const nombreUsuario = useCallback(
    (id: string | null) => {
      const p = datos?.perfiles.find((x) => x.id === id);
      return p ? p.nombre || p.email : id ? "Usuario" : "Sistema";
    },
    [datos?.perfiles]
  );

  // Solo pagos no anulados cuentan para último pago y recuperado.
  const resumen = useMemo(() => {
    const pagos = (datos?.pagos ?? []).filter((p) => !p.anulado).sort((a, b) => b.fechaPago.localeCompare(a.fechaPago));
    return {
      ultimoPago: pagos[0] ?? null,
      recuperado: pagos.reduce((t, p) => t + p.monto, 0),
    };
  }, [datos?.pagos]);

  if (!datos) {
    return <p className="p-8 text-sm text-zinc-400">Cargando cuenta...</p>;
  }

  const { cuenta } = datos;
  if (!cuenta) {
    return (
      <div className="p-8 flex flex-col gap-3">
        <p className="text-sm text-zinc-700">No se encontró la cuenta o no tienes acceso a ella.</p>
        <Link href={`${baseStaff(pathname)}/cartera`} className="text-sm text-nora-blue hover:underline">Volver a Cartera</Link>
      </div>
    );
  }

  const esAdmin = datos.yo?.rol === "admin";
  const pendientes = datos.cola.filter((id) => id !== cuenta.id);
  const comentarios = datos.actividades.filter((a) => a.tipo === "comentario");
  const promesasPendientes = datos.promesas.filter((p) => p.estado === "pendiente");
  const collector = datos.perfiles.find((p) => p.id === cuenta.collectorId);
  const bloqueado =
    cuenta.estado === "cliente_fallecido" && !esAdmin
      ? "Cuenta en «Cliente fallecido»: las gestiones se detienen hasta que un admin la revise."
      : null;

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12">
      <BarraSuperior pantalla="Perfil del deudor" />
      <main className="p-4 md:p-8 flex flex-col gap-5 max-w-6xl w-full">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href={`${baseStaff(pathname)}/cartera`} className="text-xs text-nora-blue hover:underline">← Cartera</Link>
            <h1 className="text-2xl font-semibold text-zinc-900 mt-1">{cuenta.cliente}</h1>
            <p className="text-sm text-zinc-600">
              <span className="inline-block px-2 py-0.5 rounded-full bg-blue-50 text-nora-blue text-xs font-semibold mr-2">{cuenta.estadoNombre}</span>
              {cuenta.clienteNombre && <>Cliente: {cuenta.clienteNombre} · </>}
              Collector: {collector ? collector.nombre || collector.email : "Sin asignar"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMostrarPago(true)}
              className="h-10 px-4 rounded-lg border border-nora-line bg-white text-sm font-semibold text-zinc-800 hover:border-nora-blue"
            >
              Registrar pago
            </button>
            <button
              type="button"
              disabled={pendientes.length === 0}
              onClick={() => router.push(rutaCuenta(pathname, pendientes[0]))}
              className="h-10 px-4 rounded-lg bg-nora-blue hover:bg-nora-blue-hover disabled:bg-zinc-300 text-white text-sm font-semibold"
            >
              {pendientes.length === 0 ? "No quedan pendientes hoy" : `Siguiente cuenta (faltan ${pendientes.length})`}
            </button>
          </div>
        </div>

        <section className="bg-nora-surface rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Resumen">
          <Dato titulo="Debe" valor={formatMonto(cuenta.saldoVencido, cuenta.moneda)} detalle={`Mora: ${textoMora(cuenta.vencimientoPendiente)}`} />
          <Dato
            titulo="Último pago"
            valor={resumen.ultimoPago ? formatMonto(resumen.ultimoPago.monto, cuenta.moneda) : "Sin pagos"}
            detalle={resumen.ultimoPago ? formatFecha(resumen.ultimoPago.fechaPago) : undefined}
          />
          <Dato
            titulo="Última gestión"
            valor={cuenta.ultimaGestionAt ? formatFechaHora(cuenta.ultimaGestionAt) : "Nunca"}
            detalle={`Seguimiento: ${cuenta.proximoSeguimiento ? formatFecha(cuenta.proximoSeguimiento) : "sin fecha"}`}
          />
          <Dato titulo="Total recuperado" valor={formatMonto(resumen.recuperado, cuenta.moneda)} />
        </section>

        {promesasPendientes.length > 0 && (
          <p className="text-sm text-zinc-700 bg-white border border-nora-line rounded-xl p-3">
            Promesa de pago: {promesasPendientes.map((p) => `${formatMonto(p.monto, cuenta.moneda)} el ${formatFecha(p.fecha)}`).join(" · ")}
          </p>
        )}

        <ResultadoRapidoPanel
          cuentaId={cuenta.id}
          resultados={datos.resultados}
          nombreEstado={nombreEstado}
          bloqueado={bloqueado}
          onCambio={cargar}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div className="flex flex-col gap-5">
            <Contacto
              cuenta={cuenta}
              clienteNombre={cuenta.clienteNombre ?? ""}
              collectorNombre={datos.yo?.nombre || datos.yo?.email || "NÖRA Collections"}
              plantillas={datos.plantillas}
            />
            {!bloqueado && (
              <FormularioGestion
                key={`${cuenta.id}-${cuenta.estado}`}
                cuentaId={cuenta.id}
                estadoActual={cuenta.estado}
                estados={datos.estados.filter((e) => e.activo)}
                onGuardada={cargar}
              />
            )}
            <Comentarios cuentaId={cuenta.id} comentarios={comentarios} nombreUsuario={nombreUsuario} esAdmin={esAdmin} onCambio={cargar} />
            <Documentos cuentaId={cuenta.id} documentos={datos.documentos} nombreUsuario={nombreUsuario} onCambio={cargar} />
          </div>
          <div className="flex flex-col gap-5">
            <AcuerdoCuenta cuenta={cuenta} acuerdos={datos.acuerdos} bloqueado={bloqueado !== null} onCambio={cargar} />
            <FacturasCuenta cuentaId={cuenta.id} moneda={cuenta.moneda ?? "CRC"} facturas={datos.facturas} esAdmin={esAdmin} onCambio={cargar} />
            <PagosCuenta pagos={datos.pagos} esAdmin={esAdmin} nombreUsuario={nombreUsuario} onCambio={cargar} />
          <Historial
            actividades={datos.actividades}
            cambiosEstado={datos.cambios}
            pagos={datos.pagos}
            moneda={cuenta.moneda}
            nombreEstado={nombreEstado}
            nombreUsuario={nombreUsuario}
          />
          </div>
        </div>
      </main>

      {mostrarPago && (
        <ModalPago
          cuenta={cuenta}
          facturas={datos.facturas}
          acuerdo={datos.acuerdos.find((a) => a.estado === "vigente") ?? null}
          onCerrar={() => setMostrarPago(false)}
          onRegistrado={() => {
            setMostrarPago(false);
            cargar();
          }}
        />
      )}
    </div>
  );
}
