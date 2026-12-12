// Acuerdos de pago en cuotas.
//
// El servidor crea el plan (crear_acuerdo), aplica cada pago a las cuotas en
// orden (registrar_pago) y, al pagarse todo, marca el acuerdo como cumplido y
// descuenta lo pactado. «Incumplido» no se guarda: es un acuerdo vigente con
// alguna cuota vencida sin pagar, y se calcula al leer.
import { supabase } from "@/lib/supabase";
import { hoyCR } from "@/lib/formato";

export type Frecuencia = "semanal" | "quincenal" | "mensual";
export type EstadoAcuerdo = "vigente" | "cumplido" | "cancelado";

export const FRECUENCIAS: { valor: Frecuencia; etiqueta: string }[] = [
  { valor: "semanal", etiqueta: "Semanal" },
  { valor: "quincenal", etiqueta: "Quincenal" },
  { valor: "mensual", etiqueta: "Mensual" },
];

export interface Cuota {
  id: string;
  numero: number;       // 0 = prima
  fecha: string;
  monto: number;
  interes: number;
  pagado: number;
}

export interface Acuerdo {
  id: string;
  cuentaId: string;
  creadoPor: string | null;
  createdAt: string;
  moneda: string;
  saldoAlCrear: number;
  totalLiquidar: number;
  prima: number;
  cuotas: number;
  frecuencia: Frecuencia;
  interesPct: number;
  montoInteres: number;
  descuentoPactado: number;
  estado: EstadoAcuerdo;
  cerradoEn: string | null;
  motivoCierre: string | null;
  plan: Cuota[];
  // Solo en listados generales:
  deudor?: string;
  collectorId?: string | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- filas de Supabase sin tipos generados */
const mapAcuerdo = (r: any): Acuerdo => ({
  id: r.id,
  cuentaId: r.cuenta_id,
  creadoPor: r.creado_por,
  createdAt: r.created_at,
  moneda: r.moneda,
  saldoAlCrear: Number(r.saldo_al_crear),
  totalLiquidar: Number(r.total_liquidar),
  prima: Number(r.prima),
  cuotas: r.cuotas,
  frecuencia: r.frecuencia,
  interesPct: Number(r.interes_pct),
  montoInteres: Number(r.monto_interes),
  descuentoPactado: Number(r.descuento_pactado),
  estado: r.estado,
  cerradoEn: r.cerrado_en,
  motivoCierre: r.motivo_cierre,
  plan: (r.acuerdo_cuotas ?? [])
    .map((c: any) => ({
      id: c.id,
      numero: c.numero,
      fecha: c.fecha,
      monto: Number(c.monto),
      interes: Number(c.interes),
      pagado: Number(c.pagado),
    }))
    .sort((a: Cuota, b: Cuota) => a.numero - b.numero),
  deudor: r.cuenta_cartera?.cliente,
  collectorId: r.cuenta_cartera?.user_id,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// Estado calculado
// ---------------------------------------------------------------------------

export const cuotaPendiente = (c: Cuota) => Math.round((c.monto - c.pagado) * 100) / 100;
export const cuotaVencida = (c: Cuota, hoy = hoyCR()) => cuotaPendiente(c) > 0 && c.fecha < hoy;

/** Lo que falta pagar del acuerdo (máximo que acepta un pago). */
export const pendienteAcuerdo = (a: Acuerdo) => Math.round(a.plan.reduce((t, c) => t + cuotaPendiente(c), 0) * 100) / 100;

export const proximaCuota = (a: Acuerdo) => a.plan.find((c) => cuotaPendiente(c) > 0) ?? null;

export const esIncumplido = (a: Acuerdo, hoy = hoyCR()) => a.estado === "vigente" && a.plan.some((c) => cuotaVencida(c, hoy));

export type SituacionAcuerdo = "vigente" | "incumplido" | "cumplido" | "cancelado";

export const situacionAcuerdo = (a: Acuerdo): SituacionAcuerdo => (esIncumplido(a) ? "incumplido" : a.estado);

export const ETIQUETA_SITUACION: Record<SituacionAcuerdo, { texto: string; clase: string }> = {
  vigente: { texto: "Vigente", clase: "bg-blue-50 text-nora-blue" },
  incumplido: { texto: "Incumplido", clase: "bg-red-50 text-red-700" },
  cumplido: { texto: "Cumplido", clase: "bg-emerald-50 text-emerald-700" },
  cancelado: { texto: "Cancelado", clase: "bg-zinc-100 text-zinc-600" },
};

export const nombreCuota = (c: Pick<Cuota, "numero">) => (c.numero === 0 ? "Prima" : `Cuota ${c.numero}`);

// ---------------------------------------------------------------------------
// Vista previa del plan (el servidor calcula el definitivo con la misma regla)
// ---------------------------------------------------------------------------

const redondear = (n: number) => Math.round(n * 100) / 100;

function sumarFecha(base: string, frecuencia: Frecuencia, i: number): string {
  const [y, m, d] = base.split("-").map(Number);
  if (frecuencia !== "mensual") {
    const fecha = new Date(Date.UTC(y, m - 1, d + i * (frecuencia === "semanal" ? 7 : 15)));
    return fecha.toISOString().slice(0, 10);
  }
  // Como en Postgres: el 31 + 1 mes cae en el último día del mes siguiente.
  const total = m - 1 + i;
  const anio = y + Math.floor(total / 12);
  const mes = total % 12;
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(anio, mes, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

export interface PlanPropuesto {
  financiar: number;
  interes: number;
  cuotas: { numero: number; fecha: string; monto: number; interes: number }[];
}

export function planPropuesto(p: {
  total: number;
  prima: number;
  cuotas: number;
  frecuencia: Frecuencia;
  interesPct: number;
  fechaPrima: string;
  primeraCuota: string;
}): PlanPropuesto | null {
  if (!(p.total > 0) || p.prima < 0 || p.prima >= p.total || !(p.cuotas >= 1) || !p.primeraCuota) return null;
  const financiar = redondear(p.total - p.prima);
  const interes = redondear((financiar * p.interesPct) / 100);
  const totalCuotas = redondear(financiar + interes);
  const cuota = redondear(totalCuotas / p.cuotas);
  const interesCuota = redondear(interes / p.cuotas);
  const cuotas: PlanPropuesto["cuotas"] = [];
  if (p.prima > 0) cuotas.push({ numero: 0, fecha: p.fechaPrima, monto: p.prima, interes: 0 });
  for (let i = 1; i <= p.cuotas; i++) {
    const ultima = i === p.cuotas;
    cuotas.push({
      numero: i,
      fecha: sumarFecha(p.primeraCuota, p.frecuencia, i - 1),
      monto: ultima ? redondear(totalCuotas - cuota * (p.cuotas - 1)) : cuota,
      interes: ultima ? redondear(interes - interesCuota * (p.cuotas - 1)) : interesCuota,
    });
  }
  return { financiar, interes, cuotas };
}

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------

/** Acuerdos de una cuenta, el más reciente primero. */
export async function fetchAcuerdosCuenta(cuentaId: string): Promise<Acuerdo[]> {
  const { data, error } = await supabase
    .from("acuerdos")
    .select("*, acuerdo_cuotas(*)")
    .eq("cuenta_id", cuentaId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Error fetching acuerdos:", error);
    return [];
  }
  return (data ?? []).map(mapAcuerdo);
}

/** Acuerdos de todas las cuentas visibles, con deudor y collector. */
export async function fetchAcuerdos(estados?: EstadoAcuerdo[]): Promise<Acuerdo[]> {
  let query = supabase
    .from("acuerdos")
    .select("*, acuerdo_cuotas(*), cuenta_cartera(cliente, user_id)")
    .order("created_at", { ascending: false });
  if (estados?.length) query = query.in("estado", estados);
  const { data, error } = await query;
  if (error) {
    console.error("Error fetching acuerdos:", error);
    return [];
  }
  return (data ?? []).map(mapAcuerdo);
}

export interface NuevoAcuerdo {
  cuentaId: string;
  total: number;
  prima: number;
  cuotas: number;
  frecuencia: Frecuencia;
  interesPct: number;
  fechaPrima: string | null;
  primeraCuota: string;
}

export async function crearAcuerdo(a: NuevoAcuerdo): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc("crear_acuerdo", {
    p_cuenta: a.cuentaId,
    p_total: a.total,
    p_prima: a.prima,
    p_cuotas: a.cuotas,
    p_frecuencia: a.frecuencia,
    p_interes_pct: a.interesPct,
    p_fecha_prima: a.prima > 0 ? a.fechaPrima : null,
    p_primera_cuota: a.primeraCuota,
  });
  return { error };
}

export async function cancelarAcuerdo(acuerdoId: string, motivo: string): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc("cancelar_acuerdo", { p_acuerdo: acuerdoId, p_motivo: motivo });
  return { error };
}
