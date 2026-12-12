// Facturas, pagos y comisión.
//
// El saldo, la mora y el último pago de una cuenta los calcula el servidor a
// partir de facturas y pagos. Las comisiones y tasas solo las puede leer un
// admin (RLS); las funciones de comisión de este archivo solo se llaman desde
// pantallas de admin.
import { supabase } from "@/lib/supabase";
import { hoyCR } from "@/lib/formato";

export interface Factura {
  id: string;
  cuentaId: string;
  numero: string;
  vencimiento: string | null;
  monto: number;
  saldo: number;
  esSaldoInicial: boolean;
}

export const METODOS_PAGO = [
  { clave: "sinpe", nombre: "SINPE Móvil" },
  { clave: "transferencia", nombre: "Transferencia" },
  { clave: "deposito", nombre: "Depósito" },
  { clave: "efectivo", nombre: "Efectivo" },
  { clave: "tarjeta", nombre: "Tarjeta" },
  { clave: "cheque", nombre: "Cheque" },
  { clave: "otro", nombre: "Otro" },
] as const;

export const nombreMetodo = (clave: string | null) => METODOS_PAGO.find((m) => m.clave === clave)?.nombre ?? "—";

export const TRAMOS = [
  { clave: "por_vencer", nombre: "Por vencer" },
  { clave: "1_30", nombre: "1 a 30 días" },
  { clave: "31_60", nombre: "31 a 60 días" },
  { clave: "61_90", nombre: "61 a 90 días" },
  { clave: "mas_90", nombre: "Más de 90 días" },
] as const;

export const nombreTramo = (clave: string | null) => TRAMOS.find((t) => t.clave === clave)?.nombre ?? "—";

/** Días de mora desde un vencimiento; null = «Sin fecha» (nunca 0 por falta de dato). */
export function diasMora(vencimiento: string | null | undefined): number | null {
  if (!vencimiento) return null;
  const dias = Math.round((Date.parse(hoyCR()) - Date.parse(vencimiento)) / 86_400_000);
  return Math.max(0, dias);
}

export const textoMora = (vencimiento: string | null | undefined) => {
  const d = diasMora(vencimiento);
  return d === null ? "Sin fecha" : d === 0 ? "Al día" : `${d} día${d === 1 ? "" : "s"}`;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
const mapFactura = (r: any): Factura => ({
  id: r.id,
  cuentaId: r.cuenta_id,
  numero: r.numero,
  vencimiento: r.vencimiento,
  monto: Number(r.monto),
  saldo: Number(r.saldo),
  esSaldoInicial: r.es_saldo_inicial,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// Facturas
// ---------------------------------------------------------------------------

export async function fetchFacturas(cuentaId: string): Promise<Factura[]> {
  const { data, error } = await supabase
    .from("facturas")
    .select("*")
    .eq("cuenta_id", cuentaId)
    .order("vencimiento", { ascending: true, nullsFirst: false })
    .order("numero");
  if (error) {
    console.error("Error fetching facturas:", error);
    return [];
  }
  return (data ?? []).map(mapFactura);
}

/** Facturas con saldo y sin vencimiento (para «Completar datos»). */
export async function fetchFacturasSinVencimiento(): Promise<Factura[]> {
  const { data, error } = await supabase.from("facturas").select("*").is("vencimiento", null).gt("saldo", 0);
  if (error) {
    console.error("Error fetching facturas sin vencimiento:", error);
    return [];
  }
  return (data ?? []).map(mapFactura);
}

/** Completa o corrige el vencimiento (lo puede hacer el equipo). */
export async function actualizarVencimiento(facturaId: string, vencimiento: string | null): Promise<{ error: Error | null }> {
  const { error } = await supabase.from("facturas").update({ vencimiento: vencimiento || null }).eq("id", facturaId);
  return { error };
}

/** Número y monto: solo admin (lo verifica el servidor). */
export async function editarFactura(facturaId: string, numero: string, monto: number): Promise<{ error: Error | null }> {
  const { error } = await supabase.from("facturas").update({ numero, monto }).eq("id", facturaId);
  return { error };
}

export async function eliminarFactura(facturaId: string): Promise<{ error: Error | null }> {
  const { error } = await supabase.from("facturas").delete().eq("id", facturaId);
  return { error };
}

export interface FilaFactura {
  cuentaId: string;
  numero: string;
  vencimiento: string | null;
  monto: number;
}

export interface DiferenciaSaldo {
  cuentaId: string;
  deudor: string;
  saldoActual: number;
  saldoNuevo: number;
}

/**
 * Carga facturas (admin). Las facturas reales reemplazan el saldo inicial de
 * la cuenta. Si algún saldo cambia y no se confirmó, no guarda nada y
 * devuelve las diferencias para que el admin las confirme.
 */
export async function cargarFacturas(
  filas: FilaFactura[],
  confirmarDiferencias = false
): Promise<{ guardado: boolean; diferencias: DiferenciaSaldo[]; error: Error | null }> {
  const { data, error } = await supabase.rpc("cargar_facturas", {
    p_filas: filas.map((f) => ({ cuenta_id: f.cuentaId, numero: f.numero, vencimiento: f.vencimiento, monto: f.monto })),
    p_confirmar_diferencias: confirmarDiferencias,
  });
  if (error) return { guardado: false, diferencias: [], error };
  return {
    guardado: data.guardado,
    diferencias: (data.diferencias ?? []).map((d: { cuenta_id: string; deudor: string; saldo_actual: number; saldo_nuevo: number }) => ({
      cuentaId: d.cuenta_id,
      deudor: d.deudor,
      saldoActual: Number(d.saldo_actual),
      saldoNuevo: Number(d.saldo_nuevo),
    })),
    error: null,
  };
}

// ---------------------------------------------------------------------------
// Pagos
// ---------------------------------------------------------------------------

export interface NuevoPago {
  cuentaId: string;
  monto: number;
  fecha: string;
  moneda: string;
  metodo: string;
  referencia?: string;
  comprobante?: string | null;
  facturas?: string[];
}

/** Registra el pago. Con acuerdo vigente, el servidor lo aplica a las cuotas. */
export async function registrarPago(p: NuevoPago): Promise<{ acuerdoCumplido: boolean; error: Error | null }> {
  const { data, error } = await supabase.rpc("registrar_pago", {
    p_cuenta: p.cuentaId,
    p_monto: p.monto,
    p_fecha: p.fecha,
    p_moneda: p.moneda,
    p_metodo: p.metodo,
    p_referencia: p.referencia ?? null,
    p_comprobante: p.comprobante ?? null,
    p_facturas: p.facturas?.length ? p.facturas : null,
  });
  return { acuerdoCumplido: Boolean(data?.acuerdo_cumplido), error };
}

export async function anularPago(pagoId: string, motivo: string): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc("anular_pago", { p_pago: pagoId, p_motivo: motivo });
  return { error };
}

/** Facturas a las que se aplicó cada pago (visible al equipo). */
export async function fetchAplicaciones(pagoIds: string[]): Promise<{ pagoId: string; facturaId: string; numero: string; monto: number }[]> {
  if (pagoIds.length === 0) return [];
  const { data, error } = await supabase
    .from("pago_aplicaciones")
    .select("pago_id, factura_id, monto, facturas(numero)")
    .in("pago_id", pagoIds);
  if (error) {
    console.error("Error fetching aplicaciones:", error);
    return [];
  }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  return (data ?? []).map((r: any) => ({ pagoId: r.pago_id, facturaId: r.factura_id, numero: r.facturas?.numero ?? "", monto: Number(r.monto) }));
}

export interface PagoListado {
  id: string;
  cuentaId: string;
  deudor: string;
  clienteNombre: string;
  clienteId: string;
  collectorCuenta: string | null; // collector asignado a la cuenta
  userId: string | null;          // quien registró el pago
  fecha: string;
  monto: number;
  montoInteres: number;     // parte del pago que fue interés de un acuerdo
  moneda: string;
  metodo: string | null;
  referencia: string | null;
  comprobante: string | null;
  anulado: boolean;
  motivoAnulacion: string | null;
}

/** Pagos entre dos fechas (yyyy-mm-dd, inclusive). */
export async function fetchPagos(desde: string, hasta: string): Promise<PagoListado[]> {
  const { data, error } = await supabase
    .from("historial_pagos")
    .select("*, cuenta_cartera(cliente, user_id, cliente_id, clientes(nombre))")
    .gte("fecha_pago", desde)
    .lte("fecha_pago", hasta)
    .order("fecha_pago", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Error fetching pagos:", error);
    return [];
  }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  return (data ?? []).map((r: any) => ({
    id: r.id,
    cuentaId: r.cuenta_id,
    deudor: r.cuenta_cartera?.cliente ?? "",
    clienteNombre: r.cuenta_cartera?.clientes?.nombre ?? "",
    clienteId: r.cuenta_cartera?.cliente_id ?? "",
    collectorCuenta: r.cuenta_cartera?.user_id ?? null,
    userId: r.user_id,
    fecha: r.fecha_pago,
    monto: Number(r.monto),
    montoInteres: Number(r.monto_interes ?? 0),
    moneda: r.moneda,
    metodo: r.metodo,
    referencia: r.referencia,
    comprobante: r.factura_url,
    anulado: r.anulado,
    motivoAnulacion: r.motivo_anulacion,
  }));
}

// ---------------------------------------------------------------------------
// Comisión (solo admin)
// ---------------------------------------------------------------------------

export interface ComisionPago {
  pagoId: string;
  monto: number;          // suma de comisiones calculadas
  porDefinir: boolean;    // alguna parte del pago aún sin comisión
  detalle: { tramo: string | null; tasa: number | null; aplicado: number; comision: number | null; motivo: string | null }[];
}

export async function fetchComisiones(pagoIds: string[]): Promise<Map<string, ComisionPago>> {
  const mapa = new Map<string, ComisionPago>();
  if (pagoIds.length === 0) return mapa;
  // En lotes: muchos ids en un solo filtro exceden el largo de la URL.
  const lotes: string[][] = [];
  for (let i = 0; i < pagoIds.length; i += 150) lotes.push(pagoIds.slice(i, i + 150));
  const respuestas = await Promise.all(
    lotes.map((ids) =>
      supabase
        .from("comisiones")
        .select("tramo, tasa, monto, estado, motivo, pago_aplicaciones!inner(pago_id, monto)")
        .in("pago_aplicaciones.pago_id", ids)
    )
  );
  const error = respuestas.find((r) => r.error)?.error;
  if (error) {
    console.error("Error fetching comisiones:", error);
    return mapa;
  }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  respuestas.flatMap((r) => r.data ?? []).forEach((r: any) => {
    const pagoId = r.pago_aplicaciones.pago_id;
    const actual: ComisionPago = mapa.get(pagoId) ?? { pagoId, monto: 0, porDefinir: false, detalle: [] };
    actual.monto += r.estado === "calculada" ? Number(r.monto) : 0;
    actual.porDefinir ||= r.estado === "por_definir";
    actual.detalle.push({
      tramo: r.tramo,
      tasa: r.tasa === null ? null : Number(r.tasa),
      aplicado: Number(r.pago_aplicaciones.monto),
      comision: r.monto === null ? null : Number(r.monto),
      motivo: r.motivo,
    });
    mapa.set(pagoId, actual);
  });
  return mapa;
}

/** Comisión calculada del mes en curso y acumulada, por moneda (solo admin). */
export async function fetchTotalesComision(): Promise<{ mes: { moneda: string; monto: number }[]; acumulada: { moneda: string; monto: number }[] }> {
  const { data, error } = await supabase
    .from("comisiones")
    .select("monto, pago_aplicaciones!inner(historial_pagos!inner(moneda, fecha_pago))")
    .eq("estado", "calculada");
  if (error) {
    console.error("Error fetching totales de comisión:", error);
    return { mes: [], acumulada: [] };
  }
  const inicioMes = `${hoyCR().slice(0, 7)}-01`;
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const filas = (data ?? []).map((r: any) => ({
    moneda: r.pago_aplicaciones.historial_pagos.moneda as string,
    fecha: r.pago_aplicaciones.historial_pagos.fecha_pago as string,
    monto: Number(r.monto),
  }));
  return { mes: filas.filter((f) => f.fecha >= inicioMes), acumulada: filas };
}

export async function fetchTramos(): Promise<{ clienteId: string; tramo: string; tasa: number }[]> {
  const { data, error } = await supabase.from("comision_tramos").select("cliente_id, tramo, tasa");
  if (error) {
    console.error("Error fetching tramos:", error);
    return [];
  }
  return (data ?? []).map((r) => ({ clienteId: r.cliente_id, tramo: r.tramo, tasa: Number(r.tasa) }));
}

/** Guarda la tasa (%) de un tramo; vacío la elimina. */
export async function guardarTasa(clienteId: string, tramo: string, tasa: number | null): Promise<{ error: Error | null }> {
  const { error } =
    tasa === null
      ? await supabase.from("comision_tramos").delete().eq("cliente_id", clienteId).eq("tramo", tramo)
      : await supabase.from("comision_tramos").upsert({ cliente_id: clienteId, tramo, tasa }, { onConflict: "cliente_id,tramo" });
  return { error };
}

export async function recalcularComisiones(): Promise<{ data: number; error: Error | null }> {
  const { data, error } = await supabase.rpc("recalcular_comisiones");
  return { data: data ?? 0, error };
}

/** Número de cada factura existente por cuenta (para evitar duplicados al cargar). */
export async function fetchNumerosFactura(): Promise<{ cuentaId: string; numero: string }[]> {
  const { data, error } = await supabase.from("facturas").select("cuenta_id, numero");
  if (error) {
    console.error("Error fetching números de factura:", error);
    return [];
  }
  return (data ?? []).map((r) => ({ cuentaId: r.cuenta_id, numero: r.numero }));
}
